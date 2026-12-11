using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class OtpCleanupTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task PurgeAsync_DeletesExpiredConsumedAndRevokedTokensAcrossBothTables_WhilePreservingActiveTokens()
    {
        var baseUtc = new DateTime(2026, 12, 11, 11, 0, 0, DateTimeKind.Utc);

        // Create 4 distinct users so each active-token unique partial index allows one active token per user.
        var activeEmailUserId = Guid.CreateVersion7();
        var expiredEmailUserId = Guid.CreateVersion7();
        var consumedEmailUserId = Guid.CreateVersion7();
        var revokedEmailUserId = Guid.CreateVersion7();

        var activeEmailTokenId = Guid.CreateVersion7();
        var expiredEmailTokenId = Guid.CreateVersion7();
        var consumedEmailTokenId = Guid.CreateVersion7();
        var revokedEmailTokenId = Guid.CreateVersion7();
        var recentConsumedEmailTokenId = Guid.CreateVersion7();

        var activeResetTokenId = Guid.CreateVersion7();
        var expiredResetTokenId = Guid.CreateVersion7();
        var consumedResetTokenId = Guid.CreateVersion7();
        var revokedResetTokenId = Guid.CreateVersion7();
        var recentRevokedResetTokenId = Guid.CreateVersion7();

        await fixture.ExecuteDbAsync(async db =>
        {
            var users = new[]
            {
                CreateUser(activeEmailUserId, $"otp.active.{activeEmailUserId:N}@ogr.iu.edu.tr", baseUtc),
                CreateUser(expiredEmailUserId, $"otp.expired.{expiredEmailUserId:N}@ogr.iu.edu.tr", baseUtc),
                CreateUser(consumedEmailUserId, $"otp.consumed.{consumedEmailUserId:N}@ogr.iu.edu.tr", baseUtc),
                CreateUser(revokedEmailUserId, $"otp.revoked.{revokedEmailUserId:N}@ogr.iu.edu.tr", baseUtc),
            };
            db.Users.AddRange(users);

            db.EmailVerificationTokens.AddRange(
                // Active (must be preserved)
                new EmailVerificationToken
                {
                    Id = activeEmailTokenId,
                    UserId = activeEmailUserId,
                    Email = users[0].Email,
                    TokenHash = $"hash-{activeEmailTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-2),
                    ExpiresAtUtc = baseUtc.AddMinutes(13),
                    AttemptCount = 0
                },
                // Expired (must be deleted)
                new EmailVerificationToken
                {
                    Id = expiredEmailTokenId,
                    UserId = expiredEmailUserId,
                    Email = users[1].Email,
                    TokenHash = $"hash-{expiredEmailTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-20),
                    ExpiresAtUtc = baseUtc.AddMinutes(-5),
                    AttemptCount = 0
                },
                // Consumed past 5-min grace period (must be deleted)
                new EmailVerificationToken
                {
                    Id = consumedEmailTokenId,
                    UserId = consumedEmailUserId,
                    Email = users[2].Email,
                    TokenHash = $"hash-{consumedEmailTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-15),
                    ExpiresAtUtc = baseUtc,
                    ConsumedAtUtc = baseUtc.AddMinutes(-10),
                    AttemptCount = 0
                },
                // Revoked past 5-min grace period (must be deleted)
                new EmailVerificationToken
                {
                    Id = revokedEmailTokenId,
                    UserId = revokedEmailUserId,
                    Email = users[3].Email,
                    TokenHash = $"hash-{revokedEmailTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-15),
                    ExpiresAtUtc = baseUtc,
                    RevokedAtUtc = baseUtc.AddMinutes(-8),
                    AttemptCount = 5
                },
                // Recently consumed within 5-min grace period (preserved for resend cooldown safety)
                new EmailVerificationToken
                {
                    Id = recentConsumedEmailTokenId,
                    UserId = consumedEmailUserId,
                    Email = users[2].Email,
                    TokenHash = $"hash-{recentConsumedEmailTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-2),
                    ExpiresAtUtc = baseUtc.AddMinutes(13),
                    ConsumedAtUtc = baseUtc.AddMinutes(-1),
                    AttemptCount = 0
                });

            db.PasswordResetTokens.AddRange(
                // Active (must be preserved)
                new PasswordResetToken
                {
                    Id = activeResetTokenId,
                    UserId = activeEmailUserId,
                    TokenHash = $"hash-{activeResetTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-3),
                    ExpiresAtUtc = baseUtc.AddMinutes(12),
                    AttemptCount = 0
                },
                // Expired (must be deleted)
                new PasswordResetToken
                {
                    Id = expiredResetTokenId,
                    UserId = expiredEmailUserId,
                    TokenHash = $"hash-{expiredResetTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-30),
                    ExpiresAtUtc = baseUtc.AddMinutes(-15),
                    AttemptCount = 0
                },
                // Consumed past 5-min grace period (must be deleted)
                new PasswordResetToken
                {
                    Id = consumedResetTokenId,
                    UserId = consumedEmailUserId,
                    TokenHash = $"hash-{consumedResetTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-20),
                    ExpiresAtUtc = baseUtc.AddMinutes(-5),
                    ConsumedAtUtc = baseUtc.AddMinutes(-12),
                    AttemptCount = 0
                },
                // Revoked past 5-min grace period (must be deleted)
                new PasswordResetToken
                {
                    Id = revokedResetTokenId,
                    UserId = revokedEmailUserId,
                    TokenHash = $"hash-{revokedResetTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-20),
                    ExpiresAtUtc = baseUtc.AddMinutes(-5),
                    RevokedAtUtc = baseUtc.AddMinutes(-9),
                    AttemptCount = 5
                },
                // Recently revoked within 5-min grace period (preserved for resend cooldown safety)
                new PasswordResetToken
                {
                    Id = recentRevokedResetTokenId,
                    UserId = revokedEmailUserId,
                    TokenHash = $"hash-{recentRevokedResetTokenId:N}",
                    CreatedAtUtc = baseUtc.AddMinutes(-2),
                    ExpiresAtUtc = baseUtc.AddMinutes(13),
                    RevokedAtUtc = baseUtc.AddMinutes(-1),
                    AttemptCount = 1
                });

            await db.SaveChangesAsync();
        });

        var fixedTime = new FixedTimeProvider(new DateTimeOffset(baseUtc, TimeSpan.Zero));
        var options = Options.Create(new AuthSecurityOptions
        {
            OtpCleanupEnabled = true,
            OtpCleanupIntervalMinutes = 30,
            OtpCleanupGraceMinutes = 5,
            OtpCleanupBatchSize = 500
        });

        var processor = new OtpCleanupProcessor(
            fixture.Factory.Services.GetRequiredService<IServiceScopeFactory>(),
            fixedTime,
            options,
            NullLogger<OtpCleanupProcessor>.Instance);

        var result = await processor.PurgeAsync();

        Assert.True(result.EmailVerificationTokensDeleted >= 3);
        Assert.True(result.PasswordResetTokensDeleted >= 3);

        await fixture.ExecuteDbAsync(async db =>
        {
            // Active and within-grace tokens MUST remain
            Assert.True(await db.EmailVerificationTokens.AnyAsync(t => t.Id == activeEmailTokenId));
            Assert.True(await db.EmailVerificationTokens.AnyAsync(t => t.Id == recentConsumedEmailTokenId));
            Assert.True(await db.PasswordResetTokens.AnyAsync(t => t.Id == activeResetTokenId));
            Assert.True(await db.PasswordResetTokens.AnyAsync(t => t.Id == recentRevokedResetTokenId));

            // Expired, old consumed, and old revoked tokens MUST be deleted
            Assert.False(await db.EmailVerificationTokens.AnyAsync(t => t.Id == expiredEmailTokenId));
            Assert.False(await db.EmailVerificationTokens.AnyAsync(t => t.Id == consumedEmailTokenId));
            Assert.False(await db.EmailVerificationTokens.AnyAsync(t => t.Id == revokedEmailTokenId));

            Assert.False(await db.PasswordResetTokens.AnyAsync(t => t.Id == expiredResetTokenId));
            Assert.False(await db.PasswordResetTokens.AnyAsync(t => t.Id == consumedResetTokenId));
            Assert.False(await db.PasswordResetTokens.AnyAsync(t => t.Id == revokedResetTokenId));
        });
    }

    [Fact]
    public async Task PurgeAsync_DeletesExpiredAndOldRevokedRefreshTokens_WhilePreservingActiveAndRecentRevokedTokens()
    {
        var baseUtc = new DateTime(2026, 12, 11, 11, 30, 0, DateTimeKind.Utc);
        var userId = Guid.CreateVersion7();
        var familyId = Guid.CreateVersion7();

        var activeTokenId = Guid.CreateVersion7();
        var expiredTokenId = Guid.CreateVersion7();
        var oldRevokedTokenId = Guid.CreateVersion7();
        var recentRevokedTokenId = Guid.CreateVersion7();

        await fixture.ExecuteDbAsync(async db =>
        {
            db.Users.Add(CreateUser(userId, $"rt.cleanup.{userId:N}@ogr.iu.edu.tr", baseUtc));

            db.RefreshTokens.AddRange(
                new RefreshToken
                {
                    Id = activeTokenId,
                    UserId = userId,
                    TokenHash = $"rt-hash-{activeTokenId:N}",
                    FamilyId = familyId,
                    CreatedAtUtc = baseUtc.AddDays(-1),
                    ExpiresAtUtc = baseUtc.AddDays(13)
                },
                new RefreshToken
                {
                    Id = expiredTokenId,
                    UserId = userId,
                    TokenHash = $"rt-hash-{expiredTokenId:N}",
                    FamilyId = familyId,
                    CreatedAtUtc = baseUtc.AddDays(-15),
                    ExpiresAtUtc = baseUtc.AddMinutes(-1)
                },
                new RefreshToken
                {
                    Id = oldRevokedTokenId,
                    UserId = userId,
                    TokenHash = $"rt-hash-{oldRevokedTokenId:N}",
                    FamilyId = familyId,
                    ReplacedByTokenId = activeTokenId,
                    CreatedAtUtc = baseUtc.AddDays(-2),
                    ExpiresAtUtc = baseUtc.AddDays(12),
                    RevokedAtUtc = baseUtc.AddMinutes(-10),
                    RevokedReason = "Rotated"
                },
                new RefreshToken
                {
                    Id = recentRevokedTokenId,
                    UserId = userId,
                    TokenHash = $"rt-hash-{recentRevokedTokenId:N}",
                    FamilyId = familyId,
                    CreatedAtUtc = baseUtc.AddMinutes(-3),
                    ExpiresAtUtc = baseUtc.AddDays(14),
                    RevokedAtUtc = baseUtc.AddMinutes(-1),
                    RevokedReason = "Logout"
                });

            await db.SaveChangesAsync();
        });

        var fixedTime = new FixedTimeProvider(new DateTimeOffset(baseUtc, TimeSpan.Zero));
        var options = Options.Create(new AuthSecurityOptions
        {
            OtpCleanupEnabled = true,
            OtpCleanupIntervalMinutes = 30,
            OtpCleanupGraceMinutes = 5,
            OtpCleanupBatchSize = 500
        });

        var processor = new OtpCleanupProcessor(
            fixture.Factory.Services.GetRequiredService<IServiceScopeFactory>(),
            fixedTime,
            options,
            NullLogger<OtpCleanupProcessor>.Instance);

        var result = await processor.PurgeAsync();
        Assert.True(result.RefreshTokensDeleted >= 2);

        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.True(await db.RefreshTokens.AnyAsync(t => t.Id == activeTokenId));
            Assert.True(await db.RefreshTokens.AnyAsync(t => t.Id == recentRevokedTokenId));
            Assert.False(await db.RefreshTokens.AnyAsync(t => t.Id == expiredTokenId));
            Assert.False(await db.RefreshTokens.AnyAsync(t => t.Id == oldRevokedTokenId));
        });
    }

    [Fact]
    public async Task MediaDeletionProcessor_PurgeCompletedAsync_DeletesOldCompletedItems_WhilePreservingPendingFailedAndRecentCompleted()
    {
        var baseUtc = new DateTime(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);
        var oldCompletedId = Guid.CreateVersion7();
        var recentCompletedId = Guid.CreateVersion7();
        var pendingId = Guid.CreateVersion7();
        var failedId = Guid.CreateVersion7();

        await fixture.ExecuteDbAsync(async db =>
        {
            db.MediaDeletionOutbox.AddRange(
                new MediaDeletionOutboxItem
                {
                    Id = oldCompletedId,
                    StorageKey = $"avatars/old-{oldCompletedId:N}.png",
                    Status = MediaDeletionStatus.Completed,
                    AttemptCount = 1,
                    MaxAttempts = 6,
                    NextAttemptAtUtc = baseUtc.AddDays(-20),
                    CompletedAtUtc = baseUtc.AddDays(-15),
                    CreatedAtUtc = baseUtc.AddDays(-20),
                    UpdatedAtUtc = baseUtc.AddDays(-15)
                },
                new MediaDeletionOutboxItem
                {
                    Id = recentCompletedId,
                    StorageKey = $"avatars/recent-{recentCompletedId:N}.png",
                    Status = MediaDeletionStatus.Completed,
                    AttemptCount = 1,
                    MaxAttempts = 6,
                    NextAttemptAtUtc = baseUtc.AddDays(-2),
                    CompletedAtUtc = baseUtc.AddDays(-2),
                    CreatedAtUtc = baseUtc.AddDays(-2),
                    UpdatedAtUtc = baseUtc.AddDays(-2)
                },
                new MediaDeletionOutboxItem
                {
                    Id = pendingId,
                    StorageKey = $"avatars/pending-{pendingId:N}.png",
                    Status = MediaDeletionStatus.Pending,
                    AttemptCount = 2,
                    MaxAttempts = 6,
                    NextAttemptAtUtc = baseUtc.AddDays(-20),
                    CreatedAtUtc = baseUtc.AddDays(-20),
                    UpdatedAtUtc = baseUtc.AddDays(-20)
                },
                new MediaDeletionOutboxItem
                {
                    Id = failedId,
                    StorageKey = $"avatars/failed-{failedId:N}.png",
                    Status = MediaDeletionStatus.Failed,
                    AttemptCount = 6,
                    MaxAttempts = 6,
                    NextAttemptAtUtc = baseUtc.AddDays(-20),
                    LastError = "Transient storage failure",
                    CreatedAtUtc = baseUtc.AddDays(-20),
                    UpdatedAtUtc = baseUtc.AddDays(-19)
                });

            await db.SaveChangesAsync();
        });

        var fixedTime = new FixedTimeProvider(new DateTimeOffset(baseUtc, TimeSpan.Zero));
        var storageOptions = Options.Create(new StorageOptions
        {
            CompletedDeletionOutboxRetentionDays = 7
        });

        var processor = new MediaDeletionProcessor(
            fixture.Factory.Services.GetRequiredService<IServiceScopeFactory>(),
            fixedTime,
            NullLogger<MediaDeletionProcessor>.Instance,
            storageOptions);

        var deletedCount = await processor.PurgeCompletedAsync();
        Assert.True(deletedCount >= 1);

        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.False(await db.MediaDeletionOutbox.AnyAsync(m => m.Id == oldCompletedId));
            Assert.True(await db.MediaDeletionOutbox.AnyAsync(m => m.Id == recentCompletedId));
            Assert.True(await db.MediaDeletionOutbox.AnyAsync(m => m.Id == pendingId));
            Assert.True(await db.MediaDeletionOutbox.AnyAsync(m => m.Id == failedId));

            await db.MediaDeletionOutbox
                .Where(m => m.Id == recentCompletedId || m.Id == pendingId || m.Id == failedId)
                .ExecuteDeleteAsync();
        });
    }

    private static User CreateUser(Guid id, string email, DateTime utcNow) =>
        new()
        {
            Id = id,
            Email = email,
            FullName = "OTP Cleanup Test User",
            University = "İstanbul Üniversitesi",
            Role = UserRole.Student,
            IsEmailVerified = false,
            IsVerifiedStudent = false,
            IsActive = true,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }
}
