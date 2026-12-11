using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Processes durable media file deletion outbox items with exponential backoff retries.
/// </summary>
public sealed class MediaDeletionProcessor(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    ILogger<MediaDeletionProcessor> logger,
    IOptions<StorageOptions>? storageOptions = null)
{
    private const int DefaultBatchSize = 50;
    private const int BaseRetrySeconds = 30;
    private const int MaxRetrySeconds = 3600;

    public async Task<int> TryProcessItemsAsync(
        IReadOnlyCollection<Guid> itemIds,
        CancellationToken cancellationToken = default)
    {
        if (itemIds.Count == 0)
        {
            return 0;
        }

        using var scope = scopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var fileStorage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();

        var items = await dbContext.MediaDeletionOutbox
            .Where(i => itemIds.Contains(i.Id) && i.Status == MediaDeletionStatus.Pending)
            .ToListAsync(cancellationToken);

        return await ProcessItemsCoreAsync(dbContext, fileStorage, items, cancellationToken);
    }

    public async Task<int> ProcessDueBatchAsync(CancellationToken cancellationToken = default)
    {
        using var scope = scopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var fileStorage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();
        var utcNow = timeProvider.GetUtcNow().UtcDateTime;

        var items = await dbContext.MediaDeletionOutbox
            .Where(i => i.Status == MediaDeletionStatus.Pending && i.NextAttemptAtUtc <= utcNow)
            .OrderBy(i => i.NextAttemptAtUtc)
            .Take(DefaultBatchSize)
            .ToListAsync(cancellationToken);

        return await ProcessItemsCoreAsync(dbContext, fileStorage, items, cancellationToken);
    }

    public async Task<int> PurgeCompletedAsync(CancellationToken cancellationToken = default)
    {
        var retentionDays = Math.Max(1, storageOptions?.Value.CompletedDeletionOutboxRetentionDays ?? 14);
        var cutoffUtc = timeProvider.GetUtcNow().UtcDateTime.AddDays(-retentionDays);

        using var scope = scopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var deleted = await dbContext.MediaDeletionOutbox
            .Where(m =>
                m.Status == MediaDeletionStatus.Completed &&
                m.CompletedAtUtc != null &&
                m.CompletedAtUtc <= cutoffUtc)
            .OrderBy(m => m.CompletedAtUtc)
            .ThenBy(m => m.Id)
            .Take(DefaultBatchSize)
            .ExecuteDeleteAsync(cancellationToken);

        if (deleted > 0)
        {
            logger.LogInformation(
                "Media deletion outbox cleanup purged {CompletedCount} completed items.",
                deleted);
        }

        return deleted;
    }

    private async Task<int> ProcessItemsCoreAsync(
        ApplicationDbContext dbContext,
        IFileStorageService fileStorage,
        List<MediaDeletionOutboxItem> items,
        CancellationToken cancellationToken)
    {
        if (items.Count == 0)
        {
            return 0;
        }

        var utcNow = timeProvider.GetUtcNow().UtcDateTime;

        foreach (var item in items)
        {
            item.AttemptCount += 1;

            try
            {
                await fileStorage.DeleteAsync(item.StorageKey, cancellationToken);
                item.Status = MediaDeletionStatus.Completed;
                item.CompletedAtUtc = utcNow;
                item.LastError = null;
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                var errorMessage = ex.Message.Length > 500 ? ex.Message[..500] : ex.Message;
                item.LastError = errorMessage;

                if (item.AttemptCount >= item.MaxAttempts)
                {
                    item.Status = MediaDeletionStatus.Failed;
                    logger.LogError(
                        ex,
                        "Media deletion permanently failed after {AttemptCount} attempts for outbox item {OutboxItemId}.",
                        item.AttemptCount,
                        item.Id);
                }
                else
                {
                    var delaySeconds = Math.Min(
                        MaxRetrySeconds,
                        BaseRetrySeconds * Math.Pow(2, Math.Max(0, item.AttemptCount - 1)));
                    item.NextAttemptAtUtc = utcNow.AddSeconds(delaySeconds);
                    logger.LogWarning(
                        ex,
                        "Media deletion attempt {AttemptCount}/{MaxAttempts} failed for outbox item {OutboxItemId}; retrying at {NextAttemptAtUtc}.",
                        item.AttemptCount,
                        item.MaxAttempts,
                        item.Id,
                        item.NextAttemptAtUtc);
                }
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        return items.Count;
    }
}
