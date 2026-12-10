using System.Text.RegularExpressions;
using Azure;
using Azure.Storage.Blobs;
using Azure.Storage.Blobs.Models;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed partial class AzureBlobStorageService : IFileStorageService
{
    private readonly BlobContainerClient _containerClient;
    private readonly ILogger<AzureBlobStorageService> _logger;
    private readonly SemaphoreSlim _containerInitLock = new(1, 1);
    private volatile bool _containerEnsured;

    public AzureBlobStorageService(
        BlobServiceClient blobServiceClient,
        IOptions<StorageOptions> options,
        ILogger<AzureBlobStorageService> logger)
    {
        ArgumentNullException.ThrowIfNull(blobServiceClient);
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(logger);

        var containerName = options.Value.ContainerName?.Trim();
        if (string.IsNullOrWhiteSpace(containerName))
        {
            throw new InvalidOperationException("Storage:ContainerName must be configured for AzureBlob storage.");
        }

        _containerClient = blobServiceClient.GetBlobContainerClient(containerName);
        _logger = logger;
    }

    public async Task<StoredFileResult> SaveAsync(
        string categoryDirectory,
        Stream content,
        string canonicalExtension,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(content);

        ValidateCategoryDirectory(categoryDirectory);
        ValidateExtension(canonicalExtension);

        var fileName = $"{Guid.CreateVersion7():N}{canonicalExtension}";
        var relativeKey = $"{categoryDirectory}/{fileName}";
        if (!TryValidateStorageKey(relativeKey))
        {
            throw new InvalidOperationException("Invalid storage key path.");
        }

        await EnsurePrivateContainerExistsAsync(cancellationToken);

        var blobClient = _containerClient.GetBlobClient(relativeKey);
        var uploadOptions = new BlobUploadOptions
        {
            HttpHeaders = new BlobHttpHeaders
            {
                ContentType = ResolveContentType(canonicalExtension)
            }
        };

        try
        {
            long totalBytes;
            if (content.CanSeek)
            {
                content.Position = 0;
                totalBytes = content.Length;
                await blobClient.UploadAsync(content, uploadOptions, cancellationToken);
            }
            else
            {
                using var countingStream = new CountingReadStream(content);
                await blobClient.UploadAsync(countingStream, uploadOptions, cancellationToken);
                totalBytes = countingStream.BytesRead;
            }

            return new StoredFileResult(relativeKey, totalBytes);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (RequestFailedException ex)
        {
            _logger.LogError(
                ex,
                "Failed to upload blob for storage key {StorageKey}. Status: {Status}, ErrorCode: {ErrorCode}",
                relativeKey,
                ex.Status,
                ex.ErrorCode);
            throw;
        }
    }

    public async Task<Stream?> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (!TryValidateStorageKey(storageKey))
        {
            return null;
        }

        var blobClient = _containerClient.GetBlobClient(storageKey);

        try
        {
            return await blobClient.OpenReadAsync(
                new BlobOpenReadOptions(allowModifications: false),
                cancellationToken);
        }
        catch (RequestFailedException ex) when (ex.Status == StatusCodes.Status404NotFound)
        {
            return null;
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (RequestFailedException ex)
        {
            _logger.LogError(
                ex,
                "Failed to open blob for storage key {StorageKey}. Status: {Status}, ErrorCode: {ErrorCode}",
                storageKey,
                ex.Status,
                ex.ErrorCode);
            throw;
        }
    }

    public async Task DeleteAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (!TryValidateStorageKey(storageKey))
        {
            _logger.LogWarning("Ignored unsafe storage key deletion request.");
            return;
        }

        var blobClient = _containerClient.GetBlobClient(storageKey);

        try
        {
            await blobClient.DeleteIfExistsAsync(
                DeleteSnapshotsOption.IncludeSnapshots,
                cancellationToken: cancellationToken);
        }
        catch (RequestFailedException ex) when (ex.Status == StatusCodes.Status404NotFound)
        {
            // Container or blob does not exist; treat as idempotent deletion.
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (RequestFailedException ex)
        {
            _logger.LogError(
                ex,
                "Failed to delete blob for storage key {StorageKey}. Status: {Status}, ErrorCode: {ErrorCode}",
                storageKey,
                ex.Status,
                ex.ErrorCode);
            throw;
        }
    }

    private async Task EnsurePrivateContainerExistsAsync(CancellationToken cancellationToken)
    {
        if (_containerEnsured)
        {
            return;
        }

        await _containerInitLock.WaitAsync(cancellationToken);
        try
        {
            if (_containerEnsured)
            {
                return;
            }

            await _containerClient.CreateIfNotExistsAsync(
                PublicAccessType.None,
                cancellationToken: cancellationToken);

            _containerEnsured = true;
        }
        catch (RequestFailedException ex)
        {
            _logger.LogError(
                ex,
                "Failed to ensure private Azure Blob container exists. Status: {Status}, ErrorCode: {ErrorCode}",
                ex.Status,
                ex.ErrorCode);
            throw;
        }
        finally
        {
            _containerInitLock.Release();
        }
    }

    internal static bool TryValidateStorageKey(string? storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey) ||
            storageKey.Length > 500 ||
            storageKey.Contains('\0') ||
            storageKey.Contains('\\') ||
            storageKey.Contains(':') ||
            storageKey.StartsWith('/') ||
            storageKey.EndsWith('/') ||
            storageKey.Contains("//", StringComparison.Ordinal) ||
            storageKey.Contains("..", StringComparison.Ordinal))
        {
            return false;
        }

        var segments = storageKey.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length < 2)
        {
            return false;
        }

        foreach (var segment in segments)
        {
            if (segment is "." or ".." || !SafeSegmentRegex().IsMatch(segment))
            {
                return false;
            }
        }

        return true;
    }

    private static void ValidateCategoryDirectory(string categoryDirectory)
    {
        if (string.IsNullOrWhiteSpace(categoryDirectory))
        {
            throw new ArgumentException("Category directory is required.", nameof(categoryDirectory));
        }

        var segments = categoryDirectory.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length == 0 || segments.Any(s => !SafeCategorySegmentRegex().IsMatch(s)))
        {
            throw new ArgumentException("Category directory contains invalid characters.", nameof(categoryDirectory));
        }
    }

    private static void ValidateExtension(string extension)
    {
        if (extension is not (".jpg" or ".png" or ".webp"))
        {
            throw new ArgumentException("Unsupported canonical image extension.", nameof(extension));
        }
    }

    private static string ResolveContentType(string canonicalExtension) =>
        canonicalExtension switch
        {
            ".jpg" => "image/jpeg",
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "application/octet-stream"
        };

    [GeneratedRegex("^[a-zA-Z0-9._-]+$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeSegmentRegex();

    [GeneratedRegex("^[a-zA-Z0-9_-]+$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeCategorySegmentRegex();

    private sealed class CountingReadStream(Stream inner) : Stream
    {
        public long BytesRead { get; private set; }

        public override bool CanRead => inner.CanRead;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position
        {
            get => BytesRead;
            set => throw new NotSupportedException();
        }

        public override int Read(byte[] buffer, int offset, int count)
        {
            var read = inner.Read(buffer, offset, count);
            BytesRead += read;
            return read;
        }

        public override int Read(Span<byte> buffer)
        {
            var read = inner.Read(buffer);
            BytesRead += read;
            return read;
        }

        public override async Task<int> ReadAsync(byte[] buffer, int offset, int count, CancellationToken cancellationToken)
        {
            var read = await inner.ReadAsync(buffer.AsMemory(offset, count), cancellationToken);
            BytesRead += read;
            return read;
        }

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            var read = await inner.ReadAsync(buffer, cancellationToken);
            BytesRead += read;
            return read;
        }

        public override void Flush() => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();
    }
}
