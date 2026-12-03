using IUShare.API.DTOs.Common;
using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Messaging;

public sealed record ConversationParticipantDto(
    Guid Id,
    string FullName,
    string? Faculty,
    string? AvatarUrl);

public sealed record ConversationListingDto(
    Guid Id,
    string Title,
    ListingType Type,
    ListingStatus Status,
    decimal? Price,
    string Currency,
    bool IsFree,
    string? DurationText,
    string? PrimaryImageUrl,
    bool IsDeleted);

public sealed record ConversationDto(
    Guid Id,
    Guid ListingId,
    ConversationListingDto Listing,
    ConversationParticipantDto ListingOwner,
    ConversationParticipantDto ParticipantUser,
    ConversationParticipantDto OtherParticipant,
    string? LastMessagePreview,
    DateTime? LastMessageAtUtc,
    int UnreadCount,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record CreateOrGetConversationResult(
    ConversationDto Conversation,
    bool Created);

public sealed record ReplyMessagePreviewDto(
    Guid Id,
    Guid SenderId,
    string SenderName,
    string? Content,
    bool IsDeleted);

public sealed record MessageAttachmentDto(
    Guid Id,
    string Url,
    string FileName,
    string ContentType,
    long FileSizeBytes,
    DateTime CreatedAtUtc);

public sealed record MessageDto(
    Guid Id,
    Guid ConversationId,
    Guid SenderId,
    string SenderName,
    string Content,
    bool IsRead,
    DateTime? ReadAtUtc,
    Guid? ReplyToMessageId,
    ReplyMessagePreviewDto? ReplyTo,
    DateTime CreatedAtUtc,
    string Status = "Sent",
    DateTime? DeliveredAtUtc = null,
    Guid? ClientMessageId = null,
    IReadOnlyList<MessageAttachmentDto>? Attachments = null);

public sealed record CreateConversationRequest(Guid ListingId);

public sealed record SendMessageRequest(
    string Content,
    Guid? ReplyToMessageId = null,
    Guid? ClientMessageId = null);

public sealed record MessageHistoryQuery : PaginationQuery
{
    /// <summary>
    /// When true, page 1 contains the most recent messages (returned in chronological order),
    /// and subsequent pages load older messages for infinite scroll-up pagination.
    /// Defaults to false for backwards compatibility.
    /// </summary>
    public bool LatestFirst { get; init; }
}

public sealed record MarkReadResultDto(int MarkedCount, DateTime? ReadAtUtc = null);

public sealed record MarkDeliveredResultDto(bool Updated, DateTime? DeliveredAtUtc = null);

public sealed record UnreadCountDto(int UnreadCount);

public sealed record MessagesReadEventDto(
    Guid ConversationId,
    Guid ReadByUserId,
    DateTime ReadAtUtc,
    int MarkedCount);

public sealed record MessageDeliveredEventDto(
    Guid ConversationId,
    Guid MessageId,
    Guid DeliveredToUserId,
    DateTime DeliveredAtUtc);

public sealed record MessageDeletedEventDto(
    Guid ConversationId,
    Guid MessageId,
    Guid DeletedByUserId,
    DateTime? LastMessageAtUtc,
    string? LastMessagePreview);

public sealed record ConversationUpdatedEventDto(
    Guid ConversationId,
    DateTime? LastMessageAtUtc,
    string? LastMessagePreview,
    Guid TriggeredByUserId);

public sealed record ConversationDeletedEventDto(
    Guid ConversationId,
    Guid DeletedByUserId);
