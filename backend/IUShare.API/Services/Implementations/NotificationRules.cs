using IUShare.API.Models;
using IUShare.API.Models.Enums;

namespace IUShare.API.Services.Implementations;

/// <summary>Single source of truth mapping notification types to preference categories and Android channels.</summary>
public static class NotificationRules
{
    public const string ChannelDefault = "default";
    public const string ChannelMessages = "messages";
    public const string ChannelBorrow = "borrow";
    public const string ChannelListings = "listings";

    /// <summary>
    /// Whether the recipient wants this notification at all (in-app and push). A missing preference row means
    /// every category is enabled.
    /// </summary>
    public static bool IsCategoryEnabled(NotificationType type, UserNotificationPreference? preference)
    {
        if (preference is null)
        {
            return true;
        }

        return type switch
        {
            NotificationType.NewMessage => preference.NewMessageEnabled,
            NotificationType.NewListing => preference.NewListingEnabled,
            NotificationType.BorrowNeedCreated => preference.BorrowRequestEnabled,
            NotificationType.BorrowRequestReceived => preference.BorrowRequestEnabled,
            NotificationType.BorrowRequestApproved => preference.BorrowRequestEnabled,
            NotificationType.BorrowRequestRejected => preference.BorrowRequestEnabled,
            NotificationType.BorrowRequestCancelled => preference.BorrowRequestEnabled,
            NotificationType.BorrowHandedOver => preference.BorrowRequestEnabled,
            NotificationType.BorrowReturnRequested => preference.BorrowRequestEnabled,
            NotificationType.BorrowReturned => preference.BorrowRequestEnabled,
            NotificationType.BorrowOverdue => preference.BorrowRequestEnabled,
            NotificationType.ListingFavorited => preference.ListingFavoritedEnabled,
            NotificationType.System => preference.SystemEnabled,
            _ => true
        };
    }

    /// <summary>Master push switch. When false the notification is still stored in-app but never pushed.</summary>
    public static bool IsPushEnabled(UserNotificationPreference? preference) =>
        preference?.PushEnabled ?? true;

    public static string ResolveChannelId(NotificationType type) => type switch
    {
        NotificationType.NewMessage => ChannelMessages,
        NotificationType.NewListing => ChannelListings,
        NotificationType.ListingFavorited => ChannelListings,
        NotificationType.BorrowNeedCreated => ChannelBorrow,
        NotificationType.BorrowRequestReceived => ChannelBorrow,
        NotificationType.BorrowRequestApproved => ChannelBorrow,
        NotificationType.BorrowRequestRejected => ChannelBorrow,
        NotificationType.BorrowRequestCancelled => ChannelBorrow,
        NotificationType.BorrowHandedOver => ChannelBorrow,
        NotificationType.BorrowReturnRequested => ChannelBorrow,
        NotificationType.BorrowReturned => ChannelBorrow,
        NotificationType.BorrowOverdue => ChannelBorrow,
        _ => ChannelDefault
    };

    /// <summary>Exponential backoff with +/-20% jitter, capped.</summary>
    public static TimeSpan ComputeRetryDelay(int attemptCount, int baseSeconds, int maxSeconds)
    {
        var exponent = Math.Clamp(attemptCount - 1, 0, 20);
        var seconds = Math.Min((double)maxSeconds, baseSeconds * Math.Pow(2, exponent));
        var jitter = 1 + ((Random.Shared.NextDouble() * 0.4) - 0.2);
        return TimeSpan.FromSeconds(Math.Max(1, seconds * jitter));
    }
}
