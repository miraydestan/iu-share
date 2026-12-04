using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class Notification
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    public Guid? ActorUserId { get; set; }

    public NotificationType Type { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Body { get; set; } = string.Empty;

    public string? ReferenceType { get; set; }

    public Guid? ReferenceId { get; set; }

    public string? DeduplicationKey { get; set; }

    public bool IsRead { get; set; }

    public DateTime? ReadAtUtc { get; set; }

    public DateTime? PushSentAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public User User { get; set; } = null!;

    public User? ActorUser { get; set; }
}
