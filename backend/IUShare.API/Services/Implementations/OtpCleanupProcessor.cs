using IUShare.API.Data;
using IUShare.API.Options;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed record OtpCleanupResult(
    int EmailVerificationTokensDeleted,
    int PasswordResetTokensDeleted,
    int RefreshTokensDeleted = 0)
{
    public int TotalDeleted =>
        EmailVerificationTokensDeleted + PasswordResetTokensDeleted + RefreshTokensDeleted;
}

public sealed class OtpCleanupProcessor(
    IServiceScopeFactory scopeFactory,
    TimeProvider timeProvider,
    IOptions<AuthSecurityOptions> securityOptions,
    ILogger<OtpCleanupProcessor> logger)
{
    public async Task<OtpCleanupResult> PurgeAsync(CancellationToken cancellationToken = default)
    {
        var cfg = securityOptions.Value;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var graceCutoff = now.AddMinutes(-Math.Max(0, cfg.OtpCleanupGraceMinutes));
        var batchSize = Math.Clamp(cfg.OtpCleanupBatchSize, 1, 5000);

        using var scope = scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var emailDeleted = await db.EmailVerificationTokens
            .Where(t =>
                t.ExpiresAtUtc <= now ||
                (t.ConsumedAtUtc != null && t.ConsumedAtUtc <= graceCutoff) ||
                (t.RevokedAtUtc != null && t.RevokedAtUtc <= graceCutoff))
            .OrderBy(t => t.CreatedAtUtc)
            .ThenBy(t => t.Id)
            .Take(batchSize)
            .ExecuteDeleteAsync(cancellationToken);

        var resetDeleted = await db.PasswordResetTokens
            .Where(t =>
                t.ExpiresAtUtc <= now ||
                (t.ConsumedAtUtc != null && t.ConsumedAtUtc <= graceCutoff) ||
                (t.RevokedAtUtc != null && t.RevokedAtUtc <= graceCutoff))
            .OrderBy(t => t.CreatedAtUtc)
            .ThenBy(t => t.Id)
            .Take(batchSize)
            .ExecuteDeleteAsync(cancellationToken);

        var refreshDeleted = await db.RefreshTokens
            .Where(rt =>
                rt.ExpiresAtUtc <= now ||
                (rt.RevokedAtUtc != null && rt.RevokedAtUtc <= graceCutoff))
            .OrderBy(rt => rt.CreatedAtUtc)
            .ThenBy(rt => rt.Id)
            .Take(batchSize)
            .ExecuteDeleteAsync(cancellationToken);

        if (emailDeleted > 0 || resetDeleted > 0 || refreshDeleted > 0)
        {
            logger.LogInformation(
                "Auth token cleanup purged {EmailVerificationTokensDeleted} email verification tokens, {PasswordResetTokensDeleted} password reset tokens, and {RefreshTokensDeleted} refresh tokens.",
                emailDeleted,
                resetDeleted,
                refreshDeleted);
        }

        return new OtpCleanupResult(emailDeleted, resetDeleted, refreshDeleted);
    }
}
