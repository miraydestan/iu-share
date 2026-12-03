namespace IUShare.API.Services.Interfaces;

public sealed record StoredFileResult(string StorageKey, long SizeBytes);

/// <summary>
/// Provider-agnostic file storage abstraction so local disk storage can be swapped for
/// S3/Azure Blob/GCS in production without modifying domain services or controllers.
/// </summary>
public interface IFileStorageService
{
    Task<StoredFileResult> SaveAsync(
        string categoryDirectory,
        Stream content,
        string canonicalExtension,
        CancellationToken cancellationToken = default);

    Task<Stream?> OpenReadAsync(
        string storageKey,
        CancellationToken cancellationToken = default);

    Task DeleteAsync(
        string storageKey,
        CancellationToken cancellationToken = default);
}
