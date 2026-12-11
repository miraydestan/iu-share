using System.Buffers.Binary;
using System.Diagnostics;
using System.Security.Cryptography;
using IUShare.API.Data;
using IUShare.API.Extensions;
using IUShare.API.Models;
using IUShare.API.Options;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Npgsql;
using Xunit.Abstractions;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class AuthFoundationTests(PostgresTestFixture fixture, ITestOutputHelper output)
{
    private const string ValidJwtSigningKey = "9fK2mP7xQ4vL8nR1wT6yB3cH5jD0sA2eZ8uX4qM7";
    private const string ValidOtpPepper = "3xR9pL2mK8nQ5vW1cT7yH4jB6sF0dG2zA9uE3qN8";

    // =========================================================================
    // 1. Options Validator Unit Tests
    // =========================================================================

    [Fact]
    public void JwtOptionsValidator_AcceptsValidConfiguration()
    {
        var validator = new JwtOptionsValidator();
        var options = new JwtOptions
        {
            Issuer = "IUShare.API",
            Audience = "IUShare.Mobile",
            SigningKey = ValidJwtSigningKey,
            AccessTokenExpirationMinutes = 15,
            RefreshTokenExpirationDays = 14,
            ClockSkewSeconds = 30
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData("too-short-key-under-32-bytes")]
    [InlineData(" 9fK2mP7xQ4vL8nR1wT6yB3cH5jD0sA2eZ8uX4qM7")]
    [InlineData("9fK2mP7xQ4vL8nR1wT6yB3cH5jD0sA2eZ8uX4qM7 ")]
    [InlineData("CHANGE_ME_1234567890_abcdefghijklmnopqrstuvwxyz")]
    [InlineData("YOUR_SECRET_1234567890_abcdefghijklmnopqrstuvwxyz")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
    public void JwtOptionsValidator_RejectsMissingWeakWhitespaceOrPlaceholderKeys(string invalidKey)
    {
        var validator = new JwtOptionsValidator();
        var options = new JwtOptions
        {
            Issuer = "IUShare.API",
            Audience = "IUShare.Mobile",
            SigningKey = invalidKey
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public void EmailOptionsValidator_AllowsConsoleAndLocalSenderInDevelopmentAndTesting(string environment)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment(environment));
        var options = new EmailOptions
        {
            Provider = EmailOptions.ConsoleProvider,
            FromAddress = "noreply@iushare.local",
            FromName = "IUShare"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public void EmailOptionsValidator_RejectsConsoleProviderOutsideDevelopmentAndTesting(string environment)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment(environment));
        var options = new EmailOptions
        {
            Provider = EmailOptions.ConsoleProvider,
            FromAddress = "noreply@iushare.edu.tr",
            FromName = "IUShare"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("Development and Testing", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public void EmailOptionsValidator_RejectsDotLocalSenderOutsideDevelopmentAndTesting(string environment)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment(environment));
        var options = new EmailOptions
        {
            Provider = EmailOptions.SmtpProvider,
            FromAddress = "noreply@iushare.local",
            FromName = "IUShare",
            SmtpHost = "smtp.iushare.edu.tr",
            SmtpPort = 587,
            SecurityMode = SmtpSecurityMode.StartTls
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains(".local", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("IUShare <noreply@iushare.edu.tr>")]
    [InlineData(" noreply@iushare.edu.tr")]
    [InlineData("noreply@iushare.edu.tr ")]
    [InlineData("invalid-address")]
    [InlineData("user@localhost")]
    public void EmailOptionsValidator_RejectsDisplayNameOrMalformedFromAddress(string invalidFrom)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment("Development"));
        var options = new EmailOptions
        {
            Provider = EmailOptions.ConsoleProvider,
            FromAddress = invalidFrom,
            FromName = "IUShare"
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
    }

    [Theory]
    [InlineData(SmtpSecurityMode.StartTls, 587)]
    [InlineData(SmtpSecurityMode.SslOnConnect, 465)]
    public void EmailOptionsValidator_AcceptsTlsSmtpModesInProduction(SmtpSecurityMode mode, int port)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment("Production"));
        var options = new EmailOptions
        {
            Provider = EmailOptions.SmtpProvider,
            FromAddress = "noreply@iushare.edu.tr",
            FromName = "IUShare",
            SmtpHost = "smtp.iushare.edu.tr",
            SmtpPort = port,
            SecurityMode = mode
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Succeeded);
    }

    [Fact]
    public void EmailOptionsValidator_RejectsPlaintextSmtpInProductionAndMismatchedCredentials()
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment("Production"));
        var options = new EmailOptions
        {
            Provider = EmailOptions.SmtpProvider,
            FromAddress = "noreply@iushare.edu.tr",
            FromName = "IUShare",
            SmtpHost = "smtp.iushare.edu.tr",
            SmtpPort = 25,
            SecurityMode = SmtpSecurityMode.None,
            Username = "smtp-user",
            Password = null
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("SecurityMode", StringComparison.Ordinal));
        Assert.Contains(result.Failures!, f => f.Contains("Username", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("CHANGE_ME_SMTP_PASSWORD")]
    [InlineData("YOUR_SECRET_VALUE")]
    public void EmailOptionsValidator_RejectsPlaceholderSmtpPasswordWithoutLeakingSecret(string placeholderPassword)
    {
        var validator = new EmailOptionsValidator(new StubHostEnvironment("Production"));
        var options = new EmailOptions
        {
            Provider = EmailOptions.SmtpProvider,
            FromAddress = "noreply@iushare.edu.tr",
            FromName = "Vefalaş",
            SmtpHost = "smtp-relay.brevo.com",
            SmtpPort = 587,
            SecurityMode = SmtpSecurityMode.StartTls,
            Username = "smtp-user",
            Password = placeholderPassword
        };

        var result = validator.Validate(null, options);
        Assert.True(result.Failed);
        Assert.Contains(result.Failures!, f => f.Contains("Email:Password", StringComparison.Ordinal));
        Assert.DoesNotContain(result.Failures!, f => f.Contains(placeholderPassword, StringComparison.Ordinal));
    }

    [Fact]
    public void AuthSecurityOptionsValidator_AcceptsDefaultsAndRejectsInvalidDnsDomainsAndCooldowns()
    {
        var validator = new AuthSecurityOptionsValidator();
        var validOptions = new AuthSecurityOptions
        {
            OtpPepper = ValidOtpPepper,
            AllowedEmailDomains = ["ogr.iu.edu.tr", "istanbul.edu.tr"]
        };
        Assert.True(validator.Validate(null, validOptions).Succeeded);
        Assert.True(validator.Validate(null, new AuthSecurityOptions()).Failed);

        var invalidDomains = new[]
        {
            ".",
            "..",
            ".iu.edu.tr",
            "ogr.iu.edu.tr.",
            "user@ogr.iu.edu.tr",
            "ogr.iu.edu.tr ",
            "-bad.edu.tr",
            "123.456"
        };

        foreach (var badDomain in invalidDomains)
        {
            var badOptions = new AuthSecurityOptions { OtpPepper = ValidOtpPepper, AllowedEmailDomains = [badDomain] };
            Assert.True(validator.Validate(null, badOptions).Failed, $"Expected domain '{badDomain}' to fail.");
        }

        var duplicateDomainOptions = new AuthSecurityOptions
        {
            OtpPepper = ValidOtpPepper,
            AllowedEmailDomains = ["ogr.iu.edu.tr", "OGR.IU.EDU.TR"]
        };
        Assert.True(validator.Validate(null, duplicateDomainOptions).Failed);

        var badCooldownOptions = new AuthSecurityOptions
        {
            OtpPepper = ValidOtpPepper,
            AllowedEmailDomains = ["ogr.iu.edu.tr", "istanbul.edu.tr"],
            PasswordResetResendCooldownSeconds = 5,
            MinPasswordLength = 40,
            MaxPasswordLength = 32
        };
        var cooldownResult = validator.Validate(null, badCooldownOptions);
        Assert.True(cooldownResult.Failed);
        Assert.Contains(cooldownResult.Failures!, f => f.Contains("PasswordResetResendCooldownSeconds", StringComparison.Ordinal));
        Assert.Contains(cooldownResult.Failures!, f => f.Contains("MaxPasswordLength", StringComparison.Ordinal));
    }

    // =========================================================================
    // 2. Startup ValidateOnStart Integration Tests
    // =========================================================================

    [Fact]
    public async Task StartupValidation_FailsWhenJwtSigningKeyIsMissingOrWeak()
    {
        await using var missingKeyFactory = fixture.CreateFactoryForEnvironment(
            "Testing",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = ""
            });

        var missingEx = Assert.Throws<OptionsValidationException>(() => missingKeyFactory.CreateClient());
        Assert.Contains(missingEx.Failures, f => f.Contains("Jwt:SigningKey", StringComparison.Ordinal));

        await using var weakKeyFactory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = "short-key"
            });

        var weakEx = Assert.Throws<OptionsValidationException>(() => weakKeyFactory.CreateClient());
        Assert.Contains(weakEx.Failures, f => f.Contains("Jwt:SigningKey", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("Production")]
    [InlineData("Staging")]
    public async Task StartupValidation_FailsWhenNonDevEnvironmentUsesConsoleEmail(string environment)
    {
        await using var badEmailFactory = fixture.CreateFactoryForEnvironment(
            environment,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Email:Provider"] = EmailOptions.ConsoleProvider
            });

        var ex = Assert.Throws<OptionsValidationException>(() => badEmailFactory.CreateClient());
        Assert.Contains(ex.Failures, f => f.Contains("Email:Provider", StringComparison.Ordinal));
    }

    [Theory]
    [InlineData("Development")]
    [InlineData("Testing")]
    public async Task StartupValidation_SucceedsInDevAndTestingWithConsoleEmailAndNoSmtpCredentials(string environment)
    {
        await using var devFactory = fixture.CreateFactoryForEnvironment(
            environment,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Email:Provider"] = EmailOptions.ConsoleProvider,
                ["Email:SmtpHost"] = "",
                ["Email:Username"] = "",
                ["Email:Password"] = ""
            });

        using var client = devFactory.CreateClient();
        var response = await client.GetAsync("/api/health");
        Assert.True(response.IsSuccessStatusCode);
    }

    // =========================================================================
    // 3. PasswordHasherOptions & TimeProvider DI Tests
    // =========================================================================

    [Fact]
    public void PasswordHasher_ResolvesWithConfigured220kIterationsAndPreservesIdentityV3RehashCompatibility()
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var hasherOptions = scope.ServiceProvider.GetRequiredService<IOptions<PasswordHasherOptions>>().Value;
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<User>>();

        Assert.Equal(PasswordHasherCompatibilityMode.IdentityV3, hasherOptions.CompatibilityMode);
        Assert.Equal(ServiceCollectionExtensions.PasswordHasherIterationCount, hasherOptions.IterationCount);
        Assert.Equal(220_000, hasherOptions.IterationCount);

        var user = new User { Email = "hashcheck@ogr.iu.edu.tr", FullName = "Hash Check" };
        const string sampleSecret = "IUShare-Test-Passphrase-2026!";

        var hash = hasher.HashPassword(user, sampleSecret);
        var hashBytes = Convert.FromBase64String(hash);

        // Identity V3 format: [0]=0x01, [1..5]=PRF (2=HMACSHA512), [5..9]=IterationCount (big-endian)
        Assert.Equal(0x01, hashBytes[0]);
        Assert.Equal(2u, BinaryPrimitives.ReadUInt32BigEndian(hashBytes.AsSpan(1, 4)));
        Assert.Equal(220_000u, BinaryPrimitives.ReadUInt32BigEndian(hashBytes.AsSpan(5, 4)));

        Assert.Equal(PasswordVerificationResult.Success, hasher.VerifyHashedPassword(user, hash, sampleSecret));
        Assert.Equal(PasswordVerificationResult.Failed, hasher.VerifyHashedPassword(user, hash, "Wrong-Password!"));

        // Measure local PBKDF2-HMAC-SHA512 performance at 220,000 iterations (never logging secret or hash).
        const int benchmarkRuns = 5;
        var hashWatch = Stopwatch.StartNew();
        for (var i = 0; i < benchmarkRuns; i++)
        {
            _ = hasher.HashPassword(user, sampleSecret);
        }
        hashWatch.Stop();

        var verifyWatch = Stopwatch.StartNew();
        for (var i = 0; i < benchmarkRuns; i++)
        {
            Assert.Equal(PasswordVerificationResult.Success, hasher.VerifyHashedPassword(user, hash, sampleSecret));
        }
        verifyWatch.Stop();

        var avgHashMs = hashWatch.Elapsed.TotalMilliseconds / benchmarkRuns;
        var avgVerifyMs = verifyWatch.Elapsed.TotalMilliseconds / benchmarkRuns;
        output.WriteLine(
            $"PBKDF2-HMAC-SHA512 (220,000 iterations) avg hash: {avgHashMs:F1} ms, avg verify: {avgVerifyMs:F1} ms");
        Assert.True(avgHashMs < 2000, $"Expected average hash duration < 2000 ms, got {avgHashMs:F1} ms.");

        // Verify legacy 100,000-iteration Identity V3 hashes still verify and trigger automatic rehash upgrade.
        var legacyHasher = new PasswordHasher<User>(Microsoft.Extensions.Options.Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
            IterationCount = 100_000
        }));
        var legacyHash = legacyHasher.HashPassword(user, sampleSecret);

        Assert.Equal(
            PasswordVerificationResult.SuccessRehashNeeded,
            hasher.VerifyHashedPassword(user, legacyHash, sampleSecret));
    }

    [Fact]
    public async Task ApplicationDbContext_UsesInjectedTimeProviderForTimestamps()
    {
        var fixedUtc = new DateTimeOffset(2026, 6, 15, 10, 30, 0, TimeSpan.Zero);
        var fakeTimeProvider = new FixedTimeProvider(fixedUtc);

        var dbOptions = new DbContextOptionsBuilder<ApplicationDbContext>()
            .UseNpgsql(fixture.TestConnectionString)
            .Options;

        await using var db = new ApplicationDbContext(dbOptions, fakeTimeProvider);
        var tag = Guid.NewGuid().ToString("N")[..10];
        var user = new User
        {
            Email = $"clock_{tag}@ogr.iu.edu.tr",
            FullName = "Clock Test Student"
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();

        Assert.Equal(fixedUtc.UtcDateTime, user.CreatedAtUtc);
        Assert.Equal(DateTimeKind.Utc, user.CreatedAtUtc.Kind);
        Assert.Equal(fixedUtc.UtcDateTime, user.UpdatedAtUtc);
    }

    // =========================================================================
    // 4. PostgreSQL Schema & Constraint Tests
    // =========================================================================

    [Fact]
    public async Task UserConstraints_EnforceEmailVerificationConsistencyAndNonNegativeCounters()
    {
        var user = await fixture.SeedUserAsync("Constraint Student");

        // IsEmailVerified = true with null EmailVerifiedAtUtc must fail check constraint
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var tracked = await db.Users.SingleAsync(u => u.Id == user.Id);
                tracked.IsEmailVerified = true;
                tracked.EmailVerifiedAtUtc = null;
                await db.SaveChangesAsync();
            }));

        // IsEmailVerified = false with non-null EmailVerifiedAtUtc must fail check constraint
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var tracked = await db.Users.SingleAsync(u => u.Id == user.Id);
                tracked.IsEmailVerified = false;
                tracked.EmailVerifiedAtUtc = DateTime.UtcNow;
                await db.SaveChangesAsync();
            }));

        // Negative FailedLoginCount must fail check constraint
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var tracked = await db.Users.SingleAsync(u => u.Id == user.Id);
                tracked.FailedLoginCount = -1;
                await db.SaveChangesAsync();
            }));

        // Negative TokenVersion must fail check constraint
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var tracked = await db.Users.SingleAsync(u => u.Id == user.Id);
                tracked.TokenVersion = -1;
                await db.SaveChangesAsync();
            }));

        // Consistent verified state succeeds
        await fixture.ExecuteDbAsync(async db =>
        {
            var tracked = await db.Users.SingleAsync(u => u.Id == user.Id);
            tracked.IsEmailVerified = true;
            tracked.EmailVerifiedAtUtc = DateTime.UtcNow;
            tracked.PasswordChangedAtUtc = DateTime.UtcNow;
            tracked.TokenVersion = 1;
            await db.SaveChangesAsync();
        });
    }

    [Fact]
    public async Task RefreshTokenConstraints_EnforceHashUniquenessFamilyIdRotationAndFkBehavior()
    {
        var user = await fixture.SeedUserAsync("Refresh Token Student");
        var now = DateTime.UtcNow;
        var familyId = Guid.CreateVersion7();
        var hash1 = CreateRandomSha256Hex();

        // Empty FamilyId rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    FamilyId = Guid.Empty,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14)
                });
                await db.SaveChangesAsync();
            }));

        // Blank TokenHash rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = "   ",
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14)
                });
                await db.SaveChangesAsync();
            }));

        // ExpiresAtUtc <= CreatedAtUtc rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now
                });
                await db.SaveChangesAsync();
            }));

        // RevokedReason without RevokedAtUtc rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14),
                    RevokedReason = "Rotated"
                });
                await db.SaveChangesAsync();
            }));

        // RevokedAtUtc < CreatedAtUtc rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14),
                    RevokedAtUtc = now.AddSeconds(-1)
                });
                await db.SaveChangesAsync();
            }));

        // Insert token1 and token2
        var (token1Id, token2Id) = await fixture.ExecuteDbAsync(async db =>
        {
            var t1 = new RefreshToken
            {
                UserId = user.Id,
                TokenHash = hash1,
                FamilyId = familyId,
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddDays(14)
            };
            var t2 = new RefreshToken
            {
                UserId = user.Id,
                TokenHash = CreateRandomSha256Hex(),
                FamilyId = familyId,
                CreatedAtUtc = now.AddMinutes(1),
                ExpiresAtUtc = now.AddDays(14)
            };
            db.RefreshTokens.AddRange(t1, t2);
            await db.SaveChangesAsync();
            return (t1.Id, t2.Id);
        });

        // Duplicate TokenHash rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.UniqueViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = hash1,
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14)
                });
                await db.SaveChangesAsync();
            }));

        // Setting ReplacedByTokenId without RevokedAtUtc rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var t1 = await db.RefreshTokens.SingleAsync(rt => rt.Id == token1Id);
                t1.ReplacedByTokenId = token2Id;
                t1.RevokedAtUtc = null;
                await db.SaveChangesAsync();
            }));

        // Valid rotation: token1 revoked and replaced by token2
        await fixture.ExecuteDbAsync(async db =>
        {
            var t1 = await db.RefreshTokens.SingleAsync(rt => rt.Id == token1Id);
            t1.RevokedAtUtc = now.AddMinutes(1);
            t1.RevokedReason = "Rotated";
            t1.ReplacedByTokenId = token2Id;
            await db.SaveChangesAsync();
        });

        // Second token pointing to the SAME ReplacedByTokenId (token2Id) rejected by unique filtered index
        await AssertPostgresErrorAsync(PostgresErrorCodes.UniqueViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.RefreshTokens.Add(new RefreshToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    FamilyId = familyId,
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddDays(14),
                    RevokedAtUtc = now.AddMinutes(1),
                    RevokedReason = "DuplicatePointer",
                    ReplacedByTokenId = token2Id
                });
                await db.SaveChangesAsync();
            }));

        // Deleting replacement token2 sets token1.ReplacedByTokenId = NULL (ON DELETE SET NULL)
        await fixture.ExecuteDbAsync(async db =>
        {
            var t2 = await db.RefreshTokens.SingleAsync(rt => rt.Id == token2Id);
            db.RefreshTokens.Remove(t2);
            await db.SaveChangesAsync();
        });

        var reloadedT1 = await fixture.ExecuteDbAsync(db =>
            db.RefreshTokens.AsNoTracking().SingleAsync(rt => rt.Id == token1Id));
        Assert.Null(reloadedT1.ReplacedByTokenId);

        // Deleting user cascades to remaining refresh tokens (ON DELETE CASCADE)
        await fixture.ExecuteDbAsync(async db =>
        {
            var trackedUser = await db.Users.SingleAsync(u => u.Id == user.Id);
            db.Users.Remove(trackedUser);
            await db.SaveChangesAsync();
        });

        var remainingCount = await fixture.ExecuteDbAsync(db =>
            db.RefreshTokens.CountAsync(rt => rt.UserId == user.Id));
        Assert.Equal(0, remainingCount);
    }

    [Fact]
    public async Task VerificationAndResetTokens_EnforceSingleActiveTokenLifecycleAndCascadeDelete()
    {
        var user = await fixture.SeedUserAsync("OTP Lifecycle Student");
        var now = DateTime.UtcNow;

        // Uppercase email on EmailVerificationToken rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.EmailVerificationTokens.Add(new EmailVerificationToken
                {
                    UserId = user.Id,
                    Email = "UPPER@OGR.IU.EDU.TR",
                    TokenHash = CreateRandomSha256Hex(),
                    CreatedAtUtc = now,
                    ExpiresAtUtc = now.AddMinutes(15)
                });
                await db.SaveChangesAsync();
            }));

        // Insert active EmailVerificationToken
        var firstVerifyId = await fixture.ExecuteDbAsync(async db =>
        {
            var token = new EmailVerificationToken
            {
                UserId = user.Id,
                Email = user.Email,
                TokenHash = CreateRandomSha256Hex(),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(15)
            };
            db.EmailVerificationTokens.Add(token);
            await db.SaveChangesAsync();
            return token.Id;
        });

        // Second concurrent active EmailVerificationToken for same user rejected (unique filtered index)
        await AssertPostgresErrorAsync(PostgresErrorCodes.UniqueViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.EmailVerificationTokens.Add(new EmailVerificationToken
                {
                    UserId = user.Id,
                    Email = user.Email,
                    TokenHash = CreateRandomSha256Hex(),
                    CreatedAtUtc = now.AddSeconds(1),
                    ExpiresAtUtc = now.AddMinutes(15)
                });
                await db.SaveChangesAsync();
            }));

        // Both ConsumedAtUtc and RevokedAtUtc simultaneously set rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var token = await db.EmailVerificationTokens.SingleAsync(t => t.Id == firstVerifyId);
                token.ConsumedAtUtc = now.AddMinutes(1);
                token.RevokedAtUtc = now.AddMinutes(1);
                await db.SaveChangesAsync();
            }));

        // Resend workflow: revoking prior token allows inserting a fresh active token
        var secondVerifyId = await fixture.ExecuteDbAsync(async db =>
        {
            var first = await db.EmailVerificationTokens.SingleAsync(t => t.Id == firstVerifyId);
            first.RevokedAtUtc = now.AddMinutes(1);

            var replacement = new EmailVerificationToken
            {
                UserId = user.Id,
                Email = user.Email,
                TokenHash = CreateRandomSha256Hex(),
                CreatedAtUtc = now.AddMinutes(1),
                ExpiresAtUtc = now.AddMinutes(16)
            };
            db.EmailVerificationTokens.Add(replacement);
            await db.SaveChangesAsync();
            return replacement.Id;
        });

        // Consuming the active token before CreatedAtUtc rejected
        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var second = await db.EmailVerificationTokens.SingleAsync(t => t.Id == secondVerifyId);
                second.ConsumedAtUtc = now; // earlier than CreatedAtUtc (now + 1m)
                await db.SaveChangesAsync();
            }));

        // PasswordResetToken single-active + resend lifecycle + negative attempt check
        var firstResetId = await fixture.ExecuteDbAsync(async db =>
        {
            var token = new PasswordResetToken
            {
                UserId = user.Id,
                TokenHash = CreateRandomSha256Hex(),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(15),
                RequestedByIp = "127.0.0.1"
            };
            db.PasswordResetTokens.Add(token);
            await db.SaveChangesAsync();
            return token.Id;
        });

        await AssertPostgresErrorAsync(PostgresErrorCodes.UniqueViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                db.PasswordResetTokens.Add(new PasswordResetToken
                {
                    UserId = user.Id,
                    TokenHash = CreateRandomSha256Hex(),
                    CreatedAtUtc = now.AddSeconds(5),
                    ExpiresAtUtc = now.AddMinutes(15)
                });
                await db.SaveChangesAsync();
            }));

        await AssertPostgresErrorAsync(PostgresErrorCodes.CheckViolation, () =>
            fixture.ExecuteDbAsync(async db =>
            {
                var token = await db.PasswordResetTokens.SingleAsync(t => t.Id == firstResetId);
                token.AttemptCount = -1;
                await db.SaveChangesAsync();
            }));

        // Revoking first reset token allows issuing replacement reset token
        await fixture.ExecuteDbAsync(async db =>
        {
            var first = await db.PasswordResetTokens.SingleAsync(t => t.Id == firstResetId);
            first.RevokedAtUtc = now.AddMinutes(2);

            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                UserId = user.Id,
                TokenHash = CreateRandomSha256Hex(),
                CreatedAtUtc = now.AddMinutes(2),
                ExpiresAtUtc = now.AddMinutes(17)
            });
            await db.SaveChangesAsync();
        });

        // Deleting user cascades to both verification and password reset tokens
        await fixture.ExecuteDbAsync(async db =>
        {
            var trackedUser = await db.Users.SingleAsync(u => u.Id == user.Id);
            db.Users.Remove(trackedUser);
            await db.SaveChangesAsync();
        });

        var remainingVerify = await fixture.ExecuteDbAsync(db =>
            db.EmailVerificationTokens.CountAsync(t => t.UserId == user.Id));
        var remainingReset = await fixture.ExecuteDbAsync(db =>
            db.PasswordResetTokens.CountAsync(t => t.UserId == user.Id));

        Assert.Equal(0, remainingVerify);
        Assert.Equal(0, remainingReset);
    }

    private static string CreateRandomSha256Hex() =>
        Convert.ToHexStringLower(SHA256.HashData(RandomNumberGenerator.GetBytes(32)));

    private static async Task AssertPostgresErrorAsync(string expectedSqlState, Func<Task> action)
    {
        var ex = await Assert.ThrowsAsync<DbUpdateException>(action);
        var pgEx = Assert.IsType<PostgresException>(ex.InnerException);
        Assert.Equal(expectedSqlState, pgEx.SqlState);
    }

    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;

        public string ApplicationName { get; set; } = "IUShare.API";

        public string ContentRootPath { get; set; } = string.Empty;

        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class FixedTimeProvider(DateTimeOffset fixedUtcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => fixedUtcNow;
    }
}
