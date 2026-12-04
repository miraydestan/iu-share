using IUShare.API.Data;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Processes durable broadcast jobs in keyset-paginated batches. Each batch runs in one transaction that holds a
/// row lock on the job (<c>FOR UPDATE SKIP LOCKED</c>), inserts notifications + push outbox rows and advances the
/// cursor atomically: a crash rolls back the batch and resumes from the last committed cursor, multiple instances
/// never process the same job concurrently, and recipients are never all loaded into memory.
/// </summary>
public sealed class NotificationFanoutProcessor(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    IOptions<NotificationDeliveryOptions> options,
    INotificationWorkSignal workSignal,
    ILogger<NotificationFanoutProcessor> logger)
{
    /// <summary>Processes one batch of the oldest due job. Returns true when a batch was committed.</summary>
    public async Task<bool> ProcessNextBatchAsync(CancellationToken cancellationToken = default)
    {
        Guid? jobId = null;

        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var realtime = scope.ServiceProvider.GetRequiredService<INotificationRealtimeNotifier>();
            var cfg = options.Value;
            var now = timeProvider.GetUtcNow().UtcDateTime;

            await using var tx = await db.Database.BeginTransactionAsync(cancellationToken);

            var job = (await db.NotificationFanoutJobs
                    .FromSql($"SELECT * FROM notification_fanout_jobs WHERE status = 'Pending' AND next_attempt_at_utc <= {now} ORDER BY created_at_utc, id LIMIT 1 FOR UPDATE SKIP LOCKED")
                    .ToListAsync(cancellationToken))
                .FirstOrDefault();

            if (job is null)
            {
                return false;
            }

            jobId = job.Id;

            var created = new List<Notification>();
            await ProcessBatchAsync(db, job, cfg, now, created, cancellationToken);

            await db.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);

            await PublishRealtimeAsync(db, job, created, realtime, cancellationToken);
            workSignal.Notify();
            return true;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Notification fan-out batch failed for job {JobId}.", jobId);
            if (jobId.HasValue)
            {
                await RecordFailureAsync(jobId.Value, ex);
            }

            return false;
        }
    }

    private static async Task ProcessBatchAsync(
        ApplicationDbContext db,
        NotificationFanoutJob job,
        NotificationDeliveryOptions cfg,
        DateTime now,
        List<Notification> created,
        CancellationToken cancellationToken)
    {
        var referenceId = job.ReferenceId;
        var targetStillValid = await db.Listings.AsNoTracking().AnyAsync(
            l => l.Id == referenceId &&
                 !l.IsDeleted &&
                 l.Status != ListingStatus.Archived &&
                 l.Status != ListingStatus.Cancelled,
            cancellationToken);

        if (!targetStillValid)
        {
            // The announced listing was removed before the broadcast finished: stop quietly.
            job.Status = FanoutJobStatus.Cancelled;
            job.LastError = "target_unavailable";
            job.CompletedAtUtc = now;
            return;
        }

        var actor = job.ActorUserId;
        var cursor = job.CursorUserId;

        var query = db.Users.AsNoTracking().Where(u => u.IsActive);
        if (actor.HasValue)
        {
            var actorId = actor.Value;
            query = query.Where(u => u.Id != actorId);
        }

        if (cursor.HasValue)
        {
            var cursorId = cursor.Value;
            query = query.Where(u => u.Id.CompareTo(cursorId) > 0);
        }

        var userIds = await query
            .OrderBy(u => u.Id)
            .Select(u => u.Id)
            .Take(cfg.FanoutBatchSize)
            .ToListAsync(cancellationToken);

        if (userIds.Count > 0)
        {
            var preferences = await db.UserNotificationPreferences.AsNoTracking()
                .Where(p => userIds.Contains(p.UserId))
                .ToDictionaryAsync(p => p.UserId, cancellationToken);

            var dedupKey = job.DeduplicationKey;
            var alreadyNotified = (await db.Notifications.AsNoTracking()
                    .Where(n => n.DeduplicationKey == dedupKey && userIds.Contains(n.UserId))
                    .Select(n => n.UserId)
                    .ToListAsync(cancellationToken))
                .ToHashSet();

            var usersWithTokens = (await db.UserPushTokens.AsNoTracking()
                    .Where(t => t.IsActive && userIds.Contains(t.UserId))
                    .Select(t => t.UserId)
                    .Distinct()
                    .ToListAsync(cancellationToken))
                .ToHashSet();

            foreach (var userId in userIds)
            {
                if (alreadyNotified.Contains(userId))
                {
                    continue;
                }

                preferences.TryGetValue(userId, out var preference);
                if (!NotificationRules.IsCategoryEnabled(job.Type, preference))
                {
                    continue;
                }

                var notification = new Notification
                {
                    UserId = userId,
                    ActorUserId = job.ActorUserId,
                    Type = job.Type,
                    Title = job.Title,
                    Body = job.Body,
                    ReferenceType = job.ReferenceType,
                    ReferenceId = job.ReferenceId,
                    DeduplicationKey = job.DeduplicationKey
                };

                db.Notifications.Add(notification);
                created.Add(notification);

                if (NotificationRules.IsPushEnabled(preference) && usersWithTokens.Contains(userId))
                {
                    db.PushOutbox.Add(new PushOutboxMessage
                    {
                        NotificationId = notification.Id,
                        UserId = userId,
                        NextAttemptAtUtc = now
                    });
                }
            }

            job.CursorUserId = userIds[^1];
            job.ProcessedCount += userIds.Count;
        }

        job.AttemptCount = 0;
        job.LastError = null;

        if (userIds.Count < cfg.FanoutBatchSize)
        {
            job.Status = FanoutJobStatus.Completed;
            job.CompletedAtUtc = now;
        }
    }

    private async Task PublishRealtimeAsync(
        ApplicationDbContext db,
        NotificationFanoutJob job,
        List<Notification> created,
        INotificationRealtimeNotifier realtime,
        CancellationToken cancellationToken)
    {
        if (created.Count == 0)
        {
            return;
        }

        try
        {
            var userIds = created.Select(n => n.UserId).ToList();

            string? actorName = null;
            if (job.ActorUserId.HasValue)
            {
                var actorId = job.ActorUserId.Value;
                actorName = await db.Users.AsNoTracking()
                    .Where(u => u.Id == actorId)
                    .Select(u => u.FullName)
                    .FirstOrDefaultAsync(cancellationToken);
            }

            var unreadByUser = await db.Notifications.AsNoTracking()
                .Where(n => userIds.Contains(n.UserId) && !n.IsRead)
                .GroupBy(n => n.UserId)
                .Select(g => new { UserId = g.Key, Count = g.Count() })
                .ToDictionaryAsync(x => x.UserId, x => x.Count, cancellationToken);

            foreach (var notification in created)
            {
                unreadByUser.TryGetValue(notification.UserId, out var unread);
                await realtime.NotifyReceivedAsync(
                    notification.UserId,
                    new NotificationReceivedEventDto(NotificationMapper.ToDto(notification, actorName), unread),
                    cancellationToken);
            }
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogWarning(ex, "Realtime publish failed for fan-out job {JobId}; clients will catch up via REST.", job.Id);
        }
    }

    private async Task RecordFailureAsync(Guid jobId, Exception error)
    {
        try
        {
            using var scope = scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var cfg = options.Value;
            var now = timeProvider.GetUtcNow().UtcDateTime;

            var job = await db.NotificationFanoutJobs.FirstOrDefaultAsync(j => j.Id == jobId);
            if (job is null || job.Status != FanoutJobStatus.Pending)
            {
                return;
            }

            job.AttemptCount++;
            job.LastError = NotificationTemplates.Truncate(error.Message, 500);

            if (job.AttemptCount >= cfg.MaxAttempts)
            {
                job.Status = FanoutJobStatus.Failed;
                job.CompletedAtUtc = now;
            }
            else
            {
                job.NextAttemptAtUtc = now + NotificationRules.ComputeRetryDelay(
                    job.AttemptCount, cfg.RetryBaseSeconds, cfg.RetryMaxSeconds);
            }

            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Could not record failure for fan-out job {JobId}.", jobId);
        }
    }
}
