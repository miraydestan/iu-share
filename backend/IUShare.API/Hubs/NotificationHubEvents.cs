namespace IUShare.API.Hubs;

/// <summary>
/// Notification event names delivered over the existing ChatHub connection (IHubContext broadcast only).
/// Kept separate from <see cref="ChatHub"/> so Phase 5 messaging events and hub methods stay untouched.
/// </summary>
public static class NotificationHubEvents
{
    public const string NotificationReceived = "NotificationReceived";
    public const string NotificationUnreadCountUpdated = "NotificationUnreadCountUpdated";
}
