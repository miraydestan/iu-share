using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

/// <summary>
/// Per-device delivery record for one outbox message. A row exists only once Expo gave a definitive answer
/// for that device (ticket accepted, token invalid or permanent failure), which is what makes retries idempotent
/// for devices that were already served.
/// </summary>
public class PushDelivery
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid OutboxMessageId { get; set; }

    public Guid? UserPushTokenId { get; set; }

    public string ExpoPushToken { get; set; } = string.Empty;

    public PushDeliveryStatus Status { get; set; }

    public string? TicketId { get; set; }

    public DateTime? ReceiptCheckAfterUtc { get; set; }

    public int ReceiptAttemptCount { get; set; }

    public string? ErrorCode { get; set; }

    public string? ErrorMessage { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public PushOutboxMessage OutboxMessage { get; set; } = null!;
}
