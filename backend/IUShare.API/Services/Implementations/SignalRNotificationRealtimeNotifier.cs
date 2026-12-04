using IUShare.API.DTOs.Notifications;
using IUShare.API.Hubs;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Publishes notification events over the existing ChatHub connection via IHubContext, so clients keep a single
/// WebSocket and no Phase 5 hub method or event is touched.
/// </summary>
public sealed class SignalRNotificationRealtimeNotifier(
    IHubContext<ChatHub> hubContext,
    ILogger<SignalRNotificationRealtimeNotifier> logger) : INotificationRealtimeNotifier
{
    public async Task NotifyReceivedAsync(
        Guid userId,
        NotificationReceivedEventDto payload,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return;
        }

        try
        {
            await hubContext.Clients.User(userId.ToString())
                .SendAsync(NotificationHubEvents.NotificationReceived, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to broadcast SignalR NotificationReceived event for notification {NotificationId}.", payload.Notification.Id);
        }
    }

    public async Task NotifyUnreadCountAsync(
        Guid userId,
        int unreadCount,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return;
        }

        try
        {
            await hubContext.Clients.User(userId.ToString())
                .SendAsync(
                    NotificationHubEvents.NotificationUnreadCountUpdated,
                    new NotificationUnreadCountDto(unreadCount),
                    cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Failed to broadcast SignalR NotificationUnreadCountUpdated event for user {UserId}.", userId);
        }
    }
}

public sealed class NotificationWorkSignal : INotificationWorkSignal
{
    private readonly SemaphoreSlim _semaphore = new(0, 1);

    public void Notify()
    {
        try
        {
            _semaphore.Release();
        }
        catch (SemaphoreFullException)
        {
            // A wake-up is already pending; coalesce.
        }
    }

    public async Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken) =>
        await _semaphore.WaitAsync(timeout, cancellationToken);
}
