using IUShare.API.Models;
using IUShare.API.Models.Enums;

namespace IUShare.API.Services.Interfaces;

public interface INotificationDispatcher
{
    /// <summary>
    /// Stages a notification (and its durable push outbox row) on the current unit of work. Nothing is persisted until
    /// the caller commits via SaveChanges, so the notification, the business change and the push job are atomic.
    /// Returns false when skipped (self-notification, category disabled by the recipient, or duplicate key).
    /// </summary>
    Task<bool> StageAsync(Notification notification, CancellationToken cancellationToken = default);

    /// <summary>Stages a durable broadcast job for all active users except the actor.</summary>
    Task StageFanoutAsync(
        NotificationType type,
        Guid? actorUserId,
        string title,
        string body,
        string referenceType,
        Guid referenceId,
        string deduplicationKey,
        CancellationToken cancellationToken = default);

    /// <summary>
    /// Call strictly after the transaction committed: pushes SignalR events for persisted staged notifications and
    /// wakes the delivery worker. Never throws; realtime delivery is best-effort (REST history stays authoritative).
    /// </summary>
    Task PublishStagedAsync(CancellationToken cancellationToken = default);
}
