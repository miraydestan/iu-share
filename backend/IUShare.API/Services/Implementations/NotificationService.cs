using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Exceptions;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace IUShare.API.Services.Implementations;

public sealed class NotificationService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    INotificationRealtimeNotifier realtimeNotifier,
    TimeProvider timeProvider) : INotificationService
{
    public async Task<PagedResponse<NotificationDto>> GetNotificationsAsync(
        NotificationFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var (page, pageSize) = query.Normalize();

        var q = dbContext.Notifications
            .AsNoTracking()
            .Where(n => n.UserId == currentUserId);

        if (query.UnreadOnly)
        {
            q = q.Where(n => !n.IsRead);
        }

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await q
            .OrderByDescending(n => n.CreatedAtUtc)
            .ThenByDescending(n => n.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(n => new NotificationDto(
                n.Id,
                n.UserId,
                n.ActorUserId,
                n.ActorUser != null ? n.ActorUser.FullName : null,
                n.Type,
                n.Title,
                n.Body,
                n.ReferenceType,
                n.ReferenceId,
                n.IsRead,
                n.ReadAtUtc,
                n.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return PagedResponse<NotificationDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<NotificationUnreadCountDto> GetUnreadCountAsync(
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var count = await dbContext.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == currentUserId && !n.IsRead, cancellationToken);

        return new NotificationUnreadCountDto(count);
    }

    public async Task<NotificationDto> MarkAsReadAsync(
        Guid notificationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var notification = await dbContext.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId, cancellationToken)
            ?? throw new NotFoundException("Notification not found.");

        if (notification.UserId != currentUserId)
        {
            throw new ForbiddenException("You can only access your own notifications.");
        }

        if (!notification.IsRead)
        {
            notification.IsRead = true;
            notification.ReadAtUtc = timeProvider.GetUtcNow().UtcDateTime;
            await dbContext.SaveChangesAsync(cancellationToken);
            await PublishUnreadCountAsync(currentUserId, cancellationToken);
        }

        return await dbContext.Notifications
            .AsNoTracking()
            .Where(n => n.Id == notification.Id)
            .Select(n => new NotificationDto(
                n.Id,
                n.UserId,
                n.ActorUserId,
                n.ActorUser != null ? n.ActorUser.FullName : null,
                n.Type,
                n.Title,
                n.Body,
                n.ReferenceType,
                n.ReferenceId,
                n.IsRead,
                n.ReadAtUtc,
                n.CreatedAtUtc))
            .FirstAsync(cancellationToken);
    }

    public async Task<MarkAllNotificationsReadDto> MarkAllAsReadAsync(
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var utcNow = timeProvider.GetUtcNow().UtcDateTime;

        var markedCount = await dbContext.Notifications
            .Where(n => n.UserId == currentUserId && !n.IsRead)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(n => n.IsRead, true)
                    .SetProperty(n => n.ReadAtUtc, utcNow),
                cancellationToken);

        if (markedCount > 0)
        {
            await realtimeNotifier.NotifyUnreadCountAsync(currentUserId, 0, cancellationToken);
        }

        return new MarkAllNotificationsReadDto(markedCount);
    }

    public async Task DeleteAsync(
        Guid notificationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var notification = await dbContext.Notifications
            .FirstOrDefaultAsync(n => n.Id == notificationId, cancellationToken)
            ?? throw new NotFoundException("Notification not found.");

        if (notification.UserId != currentUserId)
        {
            throw new ForbiddenException("You can only delete your own notifications.");
        }

        dbContext.Notifications.Remove(notification);
        await dbContext.SaveChangesAsync(cancellationToken);

        if (!notification.IsRead)
        {
            await PublishUnreadCountAsync(currentUserId, cancellationToken);
        }
    }

    public async Task<DeleteAllNotificationsDto> DeleteAllAsync(
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var deletedCount = await dbContext.Notifications
            .Where(n => n.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        if (deletedCount > 0)
        {
            await realtimeNotifier.NotifyUnreadCountAsync(currentUserId, 0, cancellationToken);
        }

        return new DeleteAllNotificationsDto(deletedCount);
    }

    private async Task PublishUnreadCountAsync(Guid userId, CancellationToken cancellationToken)
    {
        var count = await dbContext.Notifications
            .AsNoTracking()
            .CountAsync(n => n.UserId == userId && !n.IsRead, cancellationToken);

        await realtimeNotifier.NotifyUnreadCountAsync(userId, count, cancellationToken);
    }
}
