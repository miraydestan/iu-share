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

public sealed record MarkAllNotificationsReadDto(int MarkedCount);
