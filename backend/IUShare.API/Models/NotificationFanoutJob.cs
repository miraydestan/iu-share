using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

/// <summary>
/// Durable broadcast job (new listing / borrow need). Created in the same transaction as the business entity and
/// processed in keyset-paginated batches so recipients are never loaded into memory at once and a crash resumes from
/// <see cref="CursorUserId"/> instead of restarting or losing the broadcast.
/// </summary>
public class NotificationFanoutJob
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public NotificationType Type { get; set; }

    public Guid? ActorUserId { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    public string ReferenceType { get; set; } = string.Empty;

    public Guid ReferenceId { get; set; }

    public string DeduplicationKey { get; set; } = string.Empty;

    public FanoutJobStatus Status { get; set; } = FanoutJobStatus.Pending;

    public Guid? CursorUserId { get; set; }

    public int ProcessedCount { get; set; }

    public int AttemptCount { get; set; }

    public DateTime NextAttemptAtUtc { get; set; }

    public string? LastError { get; set; }

    public DateTime? CompletedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
