namespace IUShare.API.Models;

/// <summary>
/// Stores per-user notification channel and category preferences.
/// Missing preference rows default to enabled for all categories.
/// </summary>
public class UserNotificationPreference
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    public bool PushEnabled { get; set; } = true;

    public bool NewMessageEnabled { get; set; } = true;

    public bool BorrowRequestEnabled { get; set; } = true;

    public bool NewListingEnabled { get; set; } = true;

    public bool ListingFavoritedEnabled { get; set; } = true;

    public bool SystemEnabled { get; set; } = true;

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
