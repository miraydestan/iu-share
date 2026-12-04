using IUShare.API.DTOs.Notifications;

namespace IUShare.API.Services.Interfaces;

public interface INotificationRealtimeNotifier
{
    Task NotifyReceivedAsync(
        Guid userId,
        NotificationReceivedEventDto payload,
        CancellationToken cancellationToken = default);

    Task NotifyUnreadCountAsync(
        Guid userId,
        int unreadCount,
        CancellationToken cancellationToken = default);
}

/// <summary>Wakes the background delivery worker immediately after new work was committed.</summary>
public interface INotificationWorkSignal
{
    void Notify();

    Task WaitAsync(TimeSpan timeout, CancellationToken cancellationToken);
}
