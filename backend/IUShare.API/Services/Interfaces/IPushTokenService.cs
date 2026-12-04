using IUShare.API.DTOs.Notifications;

namespace IUShare.API.Services.Interfaces;

public interface IPushTokenService
{
    /// <summary>Idempotent upsert of the caller's device token (also re-assigns a token whose device switched accounts).</summary>
    Task<PushTokenDto> RegisterAsync(RegisterPushTokenRequest request, CancellationToken cancellationToken = default);

    Task<IReadOnlyList<PushTokenDto>> GetMyTokensAsync(CancellationToken cancellationToken = default);

    /// <summary>Deletes one of the caller's own tokens by id; ids owned by other users behave as not found.</summary>
    Task UnregisterByIdAsync(Guid tokenId, CancellationToken cancellationToken = default);

    /// <summary>Deletes the caller's own token by value. Always idempotent and never reveals foreign token ownership.</summary>
    Task UnregisterByTokenAsync(string expoPushToken, CancellationToken cancellationToken = default);
}

public interface INotificationPreferenceService
{
    Task<NotificationPreferencesDto> GetAsync(CancellationToken cancellationToken = default);

    Task<NotificationPreferencesDto> UpdateAsync(
        UpdateNotificationPreferencesRequest request,
        CancellationToken cancellationToken = default);
}
