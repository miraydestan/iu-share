using System.Text.RegularExpressions;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed partial class LocalFileStorageService : IFileStorageService
{
    private readonly string _canonicalRoot;
    private readonly string _canonicalRootWithSeparator;
    private readonly ILogger<LocalFileStorageService> _logger;

    public LocalFileStorageService(
        IOptions<StorageOptions> options,
        IHostEnvironment environment,
        ILogger<LocalFileStorageService> logger)
    {
        _logger = logger;

        var configuredRoot = options.Value.LocalRootPath.Trim();
        var combined = Path.IsPathRooted(configuredRoot)
            ? configuredRoot
            : Path.Combine(environment.ContentRootPath, configuredRoot);

        _canonicalRoot = Path.GetFullPath(combined).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        _canonicalRootWithSeparator = _canonicalRoot + Path.DirectorySeparatorChar;
        Directory.CreateDirectory(_canonicalRoot);
    }

    public async Task<StoredFileResult> SaveAsync(
        string categoryDirectory,
        Stream content,
        string canonicalExtension,
        CancellationToken cancellationToken = default)
    {
        ValidateCategoryDirectory(categoryDirectory);
        ValidateExtension(canonicalExtension);

        var fileName = $"{Guid.CreateVersion7():N}{canonicalExtension}";
        var relativeKey = $"{categoryDirectory}/{fileName}";
        var targetPath = ResolveSafePath(relativeKey);
        var targetDirectory = Path.GetDirectoryName(targetPath)!;
        Directory.CreateDirectory(targetDirectory);

        var tempPath = $"{targetPath}.{Guid.NewGuid():N}.tmp";
        long totalBytes = 0;

        try
        {
            await using (var targetStream = new FileStream(
                tempPath,
                FileMode.CreateNew,
                FileAccess.Write,
                FileShare.None,
                bufferSize: 81920,
                useAsync: true))
            {
                if (content.CanSeek)
                {
                    content.Position = 0;
                }

                await content.CopyToAsync(targetStream, cancellationToken);
                await targetStream.FlushAsync(cancellationToken);
                totalBytes = targetStream.Length;
            }

            File.Move(tempPath, targetPath, overwrite: false);
            return new StoredFileResult(relativeKey, totalBytes);
        }
        catch
        {
            TryDeleteFileQuietly(tempPath);
            throw;
        }
    }

    public Task<Stream?> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (!TryResolveSafePath(storageKey, out var fullPath) || !File.Exists(fullPath))
        {
            return Task.FromResult<Stream?>(null);
        }

        Stream stream = new FileStream(
            fullPath,
            FileMode.Open,
            FileAccess.Read,
            FileShare.Read,
            bufferSize: 81920,
            useAsync: true);

        return Task.FromResult<Stream?>(stream);
    }

    public Task DeleteAsync(
        string storageKey,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (!TryResolveSafePath(storageKey, out var fullPath))
        {
            _logger.LogWarning("Ignored unsafe storage key deletion request.");
            return Task.CompletedTask;
        }

        TryDeleteFileQuietly(fullPath);
        return Task.CompletedTask;
    }

    private string ResolveSafePath(string storageKey)
    {
        if (!TryResolveSafePath(storageKey, out var fullPath))
        {
            throw new InvalidOperationException("Invalid storage key path.");
        }

        return fullPath;
    }

    private bool TryResolveSafePath(string storageKey, out string fullPath)
    {
        fullPath = string.Empty;

        if (string.IsNullOrWhiteSpace(storageKey) ||
            storageKey.Length > 500 ||
            storageKey.Contains('\0') ||
            storageKey.Contains('\\') ||
            storageKey.Contains(':') ||
            storageKey.StartsWith('/') ||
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

        var combined = Path.Combine(new[] { _canonicalRoot }.Concat(segments).ToArray());
        var resolved = Path.GetFullPath(combined);

        var pathComparison = OperatingSystem.IsWindows()
            ? StringComparison.OrdinalIgnoreCase
            : StringComparison.Ordinal;

        if (!resolved.StartsWith(_canonicalRootWithSeparator, pathComparison))
        {
            return false;
        }

        fullPath = resolved;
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

    private static void TryDeleteFileQuietly(string path)
    {
        try
        {
            if (File.Exists(path))
            {
                File.Delete(path);
            }
        }
        catch (IOException)
        {
            // Ignore transient cleanup failure; orphan files do not expose data.
        }
        catch (UnauthorizedAccessException)
        {
            // Ignore cleanup permission failure.
        }
    }

    [GeneratedRegex("^[a-zA-Z0-9._-]+$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeSegmentRegex();

    [GeneratedRegex("^[a-zA-Z0-9_-]+$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeCategorySegmentRegex();
}
