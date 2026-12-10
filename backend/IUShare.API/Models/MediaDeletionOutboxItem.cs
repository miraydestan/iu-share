using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class MediaDeletionOutboxItem
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public string StorageKey { get; set; } = string.Empty;

    public MediaDeletionStatus Status { get; set; } = MediaDeletionStatus.Pending;

    public int AttemptCount { get; set; }

    public int MaxAttempts { get; set; } = 6;

    public DateTime NextAttemptAtUtc { get; set; }

    public string? LastError { get; set; }

    public DateTime? CompletedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
