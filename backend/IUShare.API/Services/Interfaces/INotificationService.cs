using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Notifications;

namespace IUShare.API.Services.Interfaces;

public interface INotificationService
{
    Task<PagedResponse<NotificationDto>> GetNotificationsAsync(
        NotificationFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<NotificationUnreadCountDto> GetUnreadCountAsync(CancellationToken cancellationToken = default);

    Task<NotificationDto> MarkAsReadAsync(
        Guid notificationId,
        CancellationToken cancellationToken = default);

    Task<MarkAllNotificationsReadDto> MarkAllAsReadAsync(CancellationToken cancellationToken = default);

    Task DeleteAsync(
        Guid notificationId,
        CancellationToken cancellationToken = default);

    Task<DeleteAllNotificationsDto> DeleteAllAsync(CancellationToken cancellationToken = default);
}
