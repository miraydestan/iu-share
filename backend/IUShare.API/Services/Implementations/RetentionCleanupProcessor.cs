using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed record RetentionCleanupResult(
    int TwoSidedDeletedConversationsPurged,
    int MediaOutboxItemsQueued,
    int InactivePushTokensPurged,
    int ReadNotificationsPurged,
    bool DryRun)
{
    public int TotalPurged =>
        TwoSidedDeletedConversationsPurged + InactivePushTokensPurged + ReadNotificationsPurged;
}

/// <summary>
/// Centralized, idempotent, auditable retention cleanup processor supporting DryRun auditing
/// and per-category enable flags. Never logs PII, message content, tokens, or storage keys.
/// </summary>
public sealed class RetentionCleanupProcessor(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    IOptions<RetentionOptions> retentionOptions,
    ILogger<RetentionCleanupProcessor> logger,
    MediaDeletionProcessor? mediaDeletionProcessor = null)
{
    public async Task<RetentionCleanupResult> PurgeEligibleDataAsync(CancellationToken cancellationToken = default)
    {
        var cfg = retentionOptions.Value;
        var utcNow = timeProvider.GetUtcNow().UtcDateTime;
        var batchSize = Math.Clamp(cfg.BatchSize, 1, 5000);

        var conversationsPurged = 0;
        var mediaQueued = 0;
        var pushTokensPurged = 0;
        var notificationsPurged = 0;

        if (cfg.TwoSidedDeletedConversationCleanupEnabled)
        {
            var (convCount, queuedCount) = await ProcessTwoSidedDeletedConversationsAsync(
                utcNow,
                cfg.TwoSidedDeletedConversationRetentionDays,
                batchSize,
                cfg.DryRun,
                cancellationToken);
            conversationsPurged = convCount;
            mediaQueued = queuedCount;
        }

        if (cfg.InactivePushTokenCleanupEnabled)
        {
            pushTokensPurged = await ProcessInactivePushTokensAsync(
                utcNow,
                cfg.InactivePushTokenRetentionDays,
                batchSize,
                cfg.DryRun,
                cancellationToken);
        }

        if (cfg.ReadNotificationCleanupEnabled)
        {
            notificationsPurged = await ProcessReadNotificationsAsync(
                utcNow,
                cfg.ReadNotificationRetentionDays,
                batchSize,
                cfg.DryRun,
                cancellationToken);
        }

        return new RetentionCleanupResult(
            conversationsPurged,
            mediaQueued,
            pushTokensPurged,
            notificationsPurged,
            cfg.DryRun);
    }

    private async Task<(int ConversationsPurged, int MediaOutboxItemsQueued)> ProcessTwoSidedDeletedConversationsAsync(
        DateTime utcNow,
        int retentionDays,
        int batchSize,
        bool dryRun,
        CancellationToken cancellationToken)
    {
        var cutoffUtc = utcNow.AddDays(-Math.Max(1, retentionDays));

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var eligibleIds = await db.Conversations
            .AsNoTracking()
            .Where(c =>
                c.OwnerDeletedAtUtc != null &&
                c.ParticipantDeletedAtUtc != null &&
                c.OwnerDeletedAtUtc <= cutoffUtc &&
                c.ParticipantDeletedAtUtc <= cutoffUtc)
            .OrderBy(c => c.UpdatedAtUtc)
            .ThenBy(c => c.Id)
            .Take(batchSize)
            .Select(c => c.Id)
            .ToListAsync(cancellationToken);

        if (eligibleIds.Count == 0)
        {
            return (0, 0);
        }

        if (dryRun)
        {
            var eligibleAttachments = await db.MessageAttachments
                .AsNoTracking()
                .CountAsync(a => eligibleIds.Contains(a.ConversationId), cancellationToken);

            logger.LogInformation(
                "[Retention DryRun] Two-sided deleted conversations eligible for purge before {CutoffUtc}: {ConversationCount} conversations, {AttachmentCount} attachments.",
                cutoffUtc,
                eligibleIds.Count,
                eligibleAttachments);

            return (0, 0);
        }

        var queuedOutboxIds = new List<Guid>();
        int deletedConversations;

        await using (var tx = await db.Database.BeginTransactionAsync(cancellationToken))
        {
            var attachmentKeys = await db.MessageAttachments
                .AsNoTracking()
                .Where(a => eligibleIds.Contains(a.ConversationId))
                .Select(a => a.StorageKey)
                .Distinct()
                .ToListAsync(cancellationToken);

            if (attachmentKeys.Count > 0)
            {
                var alreadyPending = await db.MediaDeletionOutbox
                    .AsNoTracking()
                    .Where(m => m.Status == MediaDeletionStatus.Pending && attachmentKeys.Contains(m.StorageKey))
                    .Select(m => m.StorageKey)
                    .ToListAsync(cancellationToken);

                var pendingSet = alreadyPending.ToHashSet(StringComparer.Ordinal);
                foreach (var storageKey in attachmentKeys)
                {
                    if (pendingSet.Contains(storageKey))
                    {
                        continue;
                    }

                    var item = new MediaDeletionOutboxItem
                    {
                        Id = Guid.CreateVersion7(),
                        StorageKey = storageKey,
                        Status = MediaDeletionStatus.Pending,
                        AttemptCount = 0,
                        MaxAttempts = 6,
                        NextAttemptAtUtc = utcNow
                    };
                    db.MediaDeletionOutbox.Add(item);
                    queuedOutboxIds.Add(item.Id);
                }

                await db.SaveChangesAsync(cancellationToken);
            }

            deletedConversations = await db.Conversations
                .Where(c => eligibleIds.Contains(c.Id))
                .ExecuteDeleteAsync(cancellationToken);

            await tx.CommitAsync(cancellationToken);
        }

        if (queuedOutboxIds.Count > 0 && mediaDeletionProcessor is not null)
        {
            try
            {
                await mediaDeletionProcessor.TryProcessItemsAsync(queuedOutboxIds, CancellationToken.None);
            }
            catch
            {
                // Outbox items remain Pending in PostgreSQL and will be retried by NotificationDeliveryWorker.
            }
        }

        logger.LogInformation(
            "[Retention Audit] Purged {ConversationCount} two-sided deleted conversations (cutoff {CutoffUtc}) and queued {MediaQueuedCount} media deletion outbox items.",
            deletedConversations,
            cutoffUtc,
            queuedOutboxIds.Count);

        return (deletedConversations, queuedOutboxIds.Count);
    }

    private async Task<int> ProcessInactivePushTokensAsync(
        DateTime utcNow,
        int retentionDays,
        int batchSize,
        bool dryRun,
        CancellationToken cancellationToken)
    {
        var cutoffUtc = utcNow.AddDays(-Math.Max(1, retentionDays));

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var query = db.UserPushTokens
            .Where(t => !t.IsActive && t.InvalidatedAtUtc != null && t.InvalidatedAtUtc <= cutoffUtc);

        if (dryRun)
        {
            var eligibleCount = await query.Take(batchSize).CountAsync(cancellationToken);
            if (eligibleCount > 0)
            {
                logger.LogInformation(
                    "[Retention DryRun] Inactive push tokens eligible for purge before {CutoffUtc}: {TokenCount}.",
                    cutoffUtc,
                    eligibleCount);
            }

            return 0;
        }

        var deleted = await query
            .OrderBy(t => t.InvalidatedAtUtc)
            .ThenBy(t => t.Id)
            .Take(batchSize)
            .ExecuteDeleteAsync(cancellationToken);

        if (deleted > 0)
        {
            logger.LogInformation(
                "[Retention Audit] Purged {TokenCount} inactive push tokens invalidated before {CutoffUtc}.",
                deleted,
                cutoffUtc);
        }

        return deleted;
    }

    private async Task<int> ProcessReadNotificationsAsync(
        DateTime utcNow,
        int retentionDays,
        int batchSize,
        bool dryRun,
        CancellationToken cancellationToken)
    {
        var cutoffUtc = utcNow.AddDays(-Math.Max(1, retentionDays));

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var query = db.Notifications
            .Where(n => n.IsRead && n.ReadAtUtc != null && n.ReadAtUtc <= cutoffUtc);

        if (dryRun)
        {
            var eligibleCount = await query.Take(batchSize).CountAsync(cancellationToken);
            if (eligibleCount > 0)
            {
                logger.LogInformation(
                    "[Retention DryRun] Read notifications eligible for purge before {CutoffUtc}: {NotificationCount}.",
                    cutoffUtc,
                    eligibleCount);
            }

            return 0;
        }

        var deleted = await query
            .OrderBy(n => n.ReadAtUtc)
            .ThenBy(n => n.Id)
            .Take(batchSize)
            .ExecuteDeleteAsync(cancellationToken);

        if (deleted > 0)
        {
            logger.LogInformation(
                "[Retention Audit] Purged {NotificationCount} read notifications read before {CutoffUtc}.",
                deleted,
                cutoffUtc);
        }

        return deleted;
    }
}
