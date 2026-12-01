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
    DateTime CreatedAtUtc);

public sealed record CreateConversationRequest(Guid ListingId);

public sealed record SendMessageRequest(
    string Content,
    Guid? ReplyToMessageId);

public sealed record MarkReadResultDto(int MarkedCount);

public sealed record UnreadCountDto(int UnreadCount);
