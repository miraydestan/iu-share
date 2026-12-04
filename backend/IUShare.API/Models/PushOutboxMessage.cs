using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

/// <summary>
/// Durable transactional-outbox record: exactly one row per notification that must be pushed.
/// Written in the same database transaction as the <see cref="Notification"/> so a committed
/// notification can never lose its push job, and survives process restarts.
/// </summary>
public class PushOutboxMessage
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid NotificationId { get; set; }

    public Guid UserId { get; set; }

    public PushOutboxStatus Status { get; set; } = PushOutboxStatus.Pending;

    public int AttemptCount { get; set; }

    public DateTime NextAttemptAtUtc { get; set; }

    public DateTime? LockedUntilUtc { get; set; }

    public string? LastError { get; set; }

    public DateTime? ProcessedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public ICollection<PushDelivery> Deliveries { get; set; } = new List<PushDelivery>();
}
