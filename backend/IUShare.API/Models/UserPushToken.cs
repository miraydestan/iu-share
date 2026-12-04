using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

/// <summary>
/// Persists Expo push notification tokens per user device to support multi-device delivery
/// and automatic invalidation of stale or unregistered tokens.
/// </summary>
public class UserPushToken
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    public string ExpoPushToken { get; set; } = string.Empty;

    public PushPlatform Platform { get; set; }

    public string? DeviceId { get; set; }

    public string? DeviceName { get; set; }

    public string? AppVersion { get; set; }

    public bool IsActive { get; set; } = true;

    public int FailureCount { get; set; }

    public string? LastFailureReason { get; set; }

    public DateTime? LastUsedAtUtc { get; set; }

    public DateTime? InvalidatedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
