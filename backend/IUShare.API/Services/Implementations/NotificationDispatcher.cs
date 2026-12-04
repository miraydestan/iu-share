using IUShare.API.Data;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Models;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Central notification service. Callers stage notifications on the same DbContext (unit of work) as their business
/// change, so the notification row, its durable push outbox row and the business data commit atomically. After the
/// transaction commits, <see cref="PublishStagedAsync"/> pushes realtime SignalR events and wakes the worker.
/// </summary>
public sealed class NotificationDispatcher(
    ApplicationDbContext dbContext,
    TimeProvider timeProvider,
    INotificationRealtimeNotifier realtimeNotifier,
    INotificationWorkSignal workSignal,
    ILogger<NotificationDispatcher> logger) : INotificationDispatcher
{
    private readonly List<Notification> _staged = [];
    private bool _hasStagedWork;

    public async Task<bool> StageAsync(Notification notification, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(notification);

        if (notification.UserId == Guid.Empty)
        {
            return false;
        }

        // A user's own action must never notify that same user.
        if (notification.ActorUserId.HasValue && notification.ActorUserId.Value == notification.UserId)
        {
            return false;
        }

        var preference = await dbContext.UserNotificationPreferences
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == notification.UserId, cancellationToken);

        if (!NotificationRules.IsCategoryEnabled(notification.Type, preference))
        {
            return false;
        }

        if (!string.IsNullOrEmpty(notification.DeduplicationKey))
        {
            var key = notification.DeduplicationKey;
            var userId = notification.UserId;

            var duplicate =
                _staged.Any(n => n.UserId == userId && n.DeduplicationKey == key) ||
                await dbContext.Notifications.AsNoTracking()
                    .AnyAsync(n => n.UserId == userId && n.DeduplicationKey == key, cancellationToken);

            if (duplicate)
            {
                return false;
            }
        }

        dbContext.Notifications.Add(notification);
        _staged.Add(notification);
        _hasStagedWork = true;

        if (NotificationRules.IsPushEnabled(preference) &&
            await dbContext.UserPushTokens.AsNoTracking()
                .AnyAsync(t => t.UserId == notification.UserId && t.IsActive, cancellationToken))
        {
            dbContext.PushOutbox.Add(new PushOutboxMessage
            {
                NotificationId = notification.Id,
                UserId = notification.UserId,
                NextAttemptAtUtc = timeProvider.GetUtcNow().UtcDateTime
            });
        }

        return true;
    }

    public async Task StageFanoutAsync(
        Models.Enums.NotificationType type,
        Guid? actorUserId,
        string title,
        string body,
        string referenceType,
        Guid referenceId,
        string deduplicationKey,
        CancellationToken cancellationToken = default)
    {
        if (await dbContext.NotificationFanoutJobs.AsNoTracking()
                .AnyAsync(j => j.DeduplicationKey == deduplicationKey, cancellationToken))
        {
            return;
        }

        dbContext.NotificationFanoutJobs.Add(new NotificationFanoutJob
        {
            Type = type,
            ActorUserId = actorUserId,
            Title = NotificationTemplates.Truncate(title, NotificationTemplates.MaxTitleLength),
            Body = NotificationTemplates.Truncate(body, NotificationTemplates.MaxBodyLength),
            ReferenceType = referenceType,
            ReferenceId = referenceId,
            DeduplicationKey = deduplicationKey,
            NextAttemptAtUtc = timeProvider.GetUtcNow().UtcDateTime
        });

        _hasStagedWork = true;
    }

    public async Task PublishStagedAsync(CancellationToken cancellationToken = default)
    {
        if (!_hasStagedWork)
        {
            return;
        }

        var candidates = _staged.ToList();
        _staged.Clear();
        _hasStagedWork = false;

        try
        {
            // Only notifications that were really persisted (state Unchanged after SaveChanges) are published,
            // so a rolled-back transaction can never leak a phantom realtime event.
            var persisted = candidates
                .Where(n => dbContext.Entry(n).State == EntityState.Unchanged)
                .ToList();

            if (persisted.Count > 0)
            {
                await PublishRealtimeAsync(persisted, cancellationToken);
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to publish realtime notification events; clients will catch up via REST.");
        }
        finally
        {
            workSignal.Notify();
        }
    }

    private async Task PublishRealtimeAsync(List<Notification> persisted, CancellationToken cancellationToken)
    {
        var userIds = persisted.Select(n => n.UserId).Distinct().ToList();
        var actorIds = persisted
            .Where(n => n.ActorUserId.HasValue)
            .Select(n => n.ActorUserId!.Value)
            .Distinct()
            .ToList();

        var actorNames = actorIds.Count == 0
            ? new Dictionary<Guid, string>()
            : await dbContext.Users.AsNoTracking()
                .Where(u => actorIds.Contains(u.Id))
                .ToDictionaryAsync(u => u.Id, u => u.FullName, cancellationToken);

        var unreadByUser = await dbContext.Notifications.AsNoTracking()
            .Where(n => userIds.Contains(n.UserId) && !n.IsRead)
            .GroupBy(n => n.UserId)
            .Select(g => new { UserId = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.UserId, x => x.Count, cancellationToken);

        foreach (var notification in persisted)
        {
            string? actorName = null;
            if (notification.ActorUserId.HasValue &&
                actorNames.TryGetValue(notification.ActorUserId.Value, out var name))
            {
                actorName = name;
            }

            var dto = NotificationMapper.ToDto(notification, actorName);
            unreadByUser.TryGetValue(notification.UserId, out var unread);

            await realtimeNotifier.NotifyReceivedAsync(
                notification.UserId,
                new NotificationReceivedEventDto(dto, unread),
                cancellationToken);
        }
    }
}

public static class NotificationMapper
{
    public static NotificationDto ToDto(Notification n, string? actorName) =>
        new(
            n.Id,
            n.UserId,
            n.ActorUserId,
            actorName,
            n.Type,
            n.Title,
            n.Body,
            n.ReferenceType,
            n.ReferenceId,
            n.IsRead,
            n.ReadAtUtc,
            n.CreatedAtUtc);
}
