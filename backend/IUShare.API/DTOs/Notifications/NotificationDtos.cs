using IUShare.API.DTOs.Common;
using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Notifications;

public sealed record NotificationDto(
    Guid Id,
    Guid UserId,
    Guid? ActorUserId,
    string? ActorName,
    NotificationType Type,
    string Title,
    string Body,
    string? ReferenceType,
    Guid? ReferenceId,
    bool IsRead,
    DateTime? ReadAtUtc,
    DateTime CreatedAtUtc);

public sealed record NotificationFilterQuery : PaginationQuery
{
    public bool UnreadOnly { get; init; }
}

public sealed record NotificationUnreadCountDto(int UnreadCount);

public sealed record NotificationReceivedEventDto(NotificationDto Notification, int UnreadCount);

public sealed record MarkAllNotificationsReadDto(int MarkedCount);

public sealed record DeleteAllNotificationsDto(int DeletedCount);

public sealed record RegisterPushTokenRequest(
    string ExpoPushToken,
    PushPlatform Platform,
    string? DeviceId = null,
    string? DeviceName = null,
    string? AppVersion = null);

public sealed record UnregisterPushTokenRequest(string ExpoPushToken);

public sealed record PushTokenDto(
    Guid Id,
    string ExpoPushToken,
    PushPlatform Platform,
    string? DeviceId,
    string? DeviceName,
    string? AppVersion,
    bool IsActive,
    DateTime? LastUsedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record NotificationPreferencesDto(
    bool PushEnabled,
    bool NewMessageEnabled,
    bool BorrowRequestEnabled,
    bool NewListingEnabled,
    bool ListingFavoritedEnabled,
    bool SystemEnabled,
    DateTime UpdatedAtUtc);

public sealed record UpdateNotificationPreferencesRequest(
    bool PushEnabled,
    bool NewMessageEnabled,
    bool BorrowRequestEnabled,
    bool NewListingEnabled,
    bool ListingFavoritedEnabled,
    bool SystemEnabled);
