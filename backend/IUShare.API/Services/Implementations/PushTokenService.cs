using System.Text.RegularExpressions;
using IUShare.API.Data;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed partial class PushTokenService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IOptions<NotificationDeliveryOptions> options,
    TimeProvider timeProvider) : IPushTokenService
{
    private const int MaxTokenLength = 255;

    [GeneratedRegex(@"^Expo(nent)?PushToken\[[A-Za-z0-9_\-]{8,200}\]$", RegexOptions.CultureInvariant)]
    private static partial Regex ExpoTokenRegex();

    public async Task<PushTokenDto> RegisterAsync(
        RegisterPushTokenRequest request,
        CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var token = ValidateAndNormalize(request);

        for (var attempt = 0; ; attempt++)
        {
            var now = timeProvider.GetUtcNow().UtcDateTime;

            var entity = await dbContext.UserPushTokens
                .FirstOrDefaultAsync(t => t.ExpoPushToken == token, cancellationToken);

            var normalizedDeviceId = NormalizeOptional(request.DeviceId);
            var normalizedDeviceName = NormalizeOptional(request.DeviceName);
            var normalizedAppVersion = NormalizeOptional(request.AppVersion);

            if (entity is not null &&
                entity.UserId == userId &&
                entity.Platform == request.Platform &&
                entity.DeviceId == normalizedDeviceId &&
                entity.DeviceName == normalizedDeviceName &&
                entity.AppVersion == normalizedAppVersion &&
                entity.IsActive &&
                entity.FailureCount == 0 &&
                entity.LastFailureReason is null &&
                entity.InvalidatedAtUtc is null)
            {
                return ToDto(entity);
            }

            if (entity is null)
            {
                entity = new UserPushToken { ExpoPushToken = token };
                dbContext.UserPushTokens.Add(entity);
            }

            // A token proves possession of one physical device; if that device logs in as another user the token
            // moves to the authenticated caller and stops receiving the previous user's notifications.
            entity.UserId = userId;
            entity.Platform = request.Platform;
            entity.DeviceId = normalizedDeviceId;
            entity.DeviceName = normalizedDeviceName;
            entity.AppVersion = normalizedAppVersion;
            entity.IsActive = true;
            entity.FailureCount = 0;
            entity.LastFailureReason = null;
            entity.InvalidatedAtUtc = null;

            if (entity.DeviceId is not null)
            {
                // A rotated token for the same physical device supersedes the older one.
                var deviceId = entity.DeviceId;
                var superseded = await dbContext.UserPushTokens
                    .Where(t => t.UserId == userId &&
                                t.DeviceId == deviceId &&
                                t.IsActive &&
                                t.ExpoPushToken != token)
                    .ToListAsync(cancellationToken);

                foreach (var old in superseded)
                {
                    old.IsActive = false;
                    old.InvalidatedAtUtc = now;
                    old.LastFailureReason = "superseded_by_new_token";
                }
            }

            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (
                attempt == 0 &&
                ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                // Concurrent registration of the same token: reload and apply as an update.
                dbContext.ChangeTracker.Clear();
                continue;
            }

            await EnforceActiveTokenLimitAsync(userId, now, cancellationToken);
            return ToDto(entity);
        }
    }

    public async Task<IReadOnlyList<PushTokenDto>> GetMyTokensAsync(CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var tokens = await dbContext.UserPushTokens.AsNoTracking()
            .Where(t => t.UserId == userId && t.IsActive)
            .OrderByDescending(t => t.UpdatedAtUtc)
            .ToListAsync(cancellationToken);

        return tokens.Select(ToDto).ToList();
    }

    public async Task UnregisterByIdAsync(Guid tokenId, CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        // Ownership is part of the predicate: another user's id is indistinguishable from a missing one.
        var deleted = await dbContext.UserPushTokens
            .Where(t => t.Id == tokenId && t.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);

        if (deleted == 0)
        {
            throw new NotFoundException("Push token not found.");
        }
    }

    public async Task UnregisterByTokenAsync(string expoPushToken, CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(expoPushToken) || expoPushToken.Length > MaxTokenLength)
        {
            throw new ValidationException("expoPushToken", "A valid Expo push token is required.");
        }

        var token = expoPushToken.Trim();

        await dbContext.UserPushTokens
            .Where(t => t.ExpoPushToken == token && t.UserId == userId)
            .ExecuteDeleteAsync(cancellationToken);
    }

    private async Task EnforceActiveTokenLimitAsync(Guid userId, DateTime now, CancellationToken cancellationToken)
    {
        var max = options.Value.MaxActiveTokensPerUser;

        var surplus = await dbContext.UserPushTokens
            .Where(t => t.UserId == userId && t.IsActive)
            .OrderByDescending(t => t.UpdatedAtUtc)
            .ThenByDescending(t => t.Id)
            .Skip(max)
            .ToListAsync(cancellationToken);

        if (surplus.Count == 0)
        {
            return;
        }

        foreach (var old in surplus)
        {
            old.IsActive = false;
            old.InvalidatedAtUtc = now;
            old.LastFailureReason = "device_limit_exceeded";
        }

        await dbContext.SaveChangesAsync(cancellationToken);
    }

    private static string ValidateAndNormalize(RegisterPushTokenRequest request)
    {
        var errors = new Dictionary<string, string[]>();

        var token = request.ExpoPushToken?.Trim() ?? string.Empty;
        if (token.Length == 0 || token.Length > MaxTokenLength || !ExpoTokenRegex().IsMatch(token))
        {
            errors["expoPushToken"] = ["A valid Expo push token (ExponentPushToken[...]) is required."];
        }

        if (!Enum.IsDefined(request.Platform))
        {
            errors["platform"] = ["Platform must be one of: Ios, Android, Web."];
        }

        if (request.DeviceId is { Length: > 128 })
        {
            errors["deviceId"] = ["DeviceId must not exceed 128 characters."];
        }

        if (request.DeviceName is { Length: > 120 })
        {
            errors["deviceName"] = ["DeviceName must not exceed 120 characters."];
        }

        if (request.AppVersion is { Length: > 32 })
        {
            errors["appVersion"] = ["AppVersion must not exceed 32 characters."];
        }

        if (errors.Count > 0)
        {
            throw new ValidationException(errors);
        }

        return token;
    }

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static PushTokenDto ToDto(UserPushToken t) =>
        new(
            t.Id,
            t.ExpoPushToken,
            t.Platform,
            t.DeviceId,
            t.DeviceName,
            t.AppVersion,
            t.IsActive,
            t.LastUsedAtUtc,
            t.UpdatedAtUtc);
}

public sealed class NotificationPreferenceService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    TimeProvider timeProvider) : INotificationPreferenceService
{
    public async Task<NotificationPreferencesDto> GetAsync(CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var preference = await dbContext.UserNotificationPreferences.AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

        // No row yet means "everything enabled" (defaults), so reading never needs to write.
        return preference is null
            ? new NotificationPreferencesDto(true, true, true, true, true, true, timeProvider.GetUtcNow().UtcDateTime)
            : ToDto(preference);
    }

    public async Task<NotificationPreferencesDto> UpdateAsync(
        UpdateNotificationPreferencesRequest request,
        CancellationToken cancellationToken = default)
    {
        var userId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        for (var attempt = 0; ; attempt++)
        {
            var preference = await dbContext.UserNotificationPreferences
                .FirstOrDefaultAsync(p => p.UserId == userId, cancellationToken);

            if (preference is null)
            {
                preference = new UserNotificationPreference { UserId = userId };
                dbContext.UserNotificationPreferences.Add(preference);
            }

            preference.PushEnabled = request.PushEnabled;
            preference.NewMessageEnabled = request.NewMessageEnabled;
            preference.BorrowRequestEnabled = request.BorrowRequestEnabled;
            preference.NewListingEnabled = request.NewListingEnabled;
            preference.ListingFavoritedEnabled = request.ListingFavoritedEnabled;
            preference.SystemEnabled = request.SystemEnabled;

            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                return ToDto(preference);
            }
            catch (DbUpdateException ex) when (
                attempt == 0 &&
                ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
            {
                dbContext.ChangeTracker.Clear();
            }
        }
    }

    private static NotificationPreferencesDto ToDto(UserNotificationPreference p) =>
        new(
            p.PushEnabled,
            p.NewMessageEnabled,
            p.BorrowRequestEnabled,
            p.NewListingEnabled,
            p.ListingFavoritedEnabled,
            p.SystemEnabled,
            p.UpdatedAtUtc);
}
