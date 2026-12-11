using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using IUShare.API.Authentication;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class AuthSecurityRemediationTests(PostgresTestFixture fixture)
{
    private const string StrongPassword = "IuShare!2026Remediation";
    private const string NewStrongPassword = "IuShare!2027UpdatedPass";

    // =========================================================================
    // H1: Email verification does NOT grant IsVerifiedStudent (and DTOs reflect actual value)
    // =========================================================================

    [Fact]
    public async Task H1_EmailVerification_DoesNotSetIsVerifiedStudentInDbProfileOrListingOwnerDtos()
    {
        using var anonClient = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"h1.{tag}@istanbul.edu.tr";

        var regResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "Staff Member", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var regDto = (await regResp.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions))!;

        var otp = fixture.EmailSender.ExtractLatestSixDigitCode(email);
        Assert.Equal(HttpStatusCode.OK, (await anonClient.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp))).StatusCode);

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var auth = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        // Auth profile reflects IsEmailVerified = true, IsVerifiedStudent = false
        Assert.True(auth.User.IsEmailVerified);
        Assert.False(auth.User.IsVerifiedStudent);

        // Public profile DTO reflects IsVerifiedStudent = false
        var publicProfile = await anonClient.GetFromJsonAsync<PublicUserProfileDto>($"/api/users/{regDto.UserId}", PostgresTestFixture.JsonOptions);
        Assert.NotNull(publicProfile);
        Assert.False(publicProfile!.IsVerifiedStudent);

        // Listing owner DTO reflects IsVerifiedStudent = false
        using var authedClient = fixture.CreateAuthenticatedClient(auth.AccessToken);
        var listingResp = await authedClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "H1 Verification Check Book", "Economics book", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 120m, "TRY", false, null, null, null, "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, listingResp.StatusCode);
        var listing = (await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
        Assert.False(listing.Owner.IsVerifiedStudent);

        // Pre-existing IsVerifiedStudent = true is NOT overwritten if email verification occurs later
        var preVerifiedStudent = await fixture.SeedUserAsync("Already Verified Student");
        await fixture.ExecuteDbAsync(async db =>
        {
            var tokenId = Guid.CreateVersion7();
            using var scope = fixture.Factory.Services.CreateScope();
            var tokenSvc = scope.ServiceProvider.GetRequiredService<ITokenService>();
            var now = DateTime.UtcNow;
            db.EmailVerificationTokens.Add(new EmailVerificationToken
            {
                Id = tokenId,
                UserId = preVerifiedStudent.Id,
                Email = preVerifiedStudent.Email,
                TokenHash = tokenSvc.HashOtp(TokenService.EmailVerificationOtpPurpose, tokenId, preVerifiedStudent.Id, "654321"),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(15)
            });
            await db.SaveChangesAsync();
        });

        Assert.Equal(HttpStatusCode.OK, (await anonClient.PostAsJsonAsync(
            "/api/auth/verify-email",
            new VerifyEmailRequest(preVerifiedStudent.Email, "654321"))).StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var reloaded = await db.Users.AsNoTracking().SingleAsync(u => u.Id == preVerifiedStudent.Id);
            Assert.True(reloaded.IsEmailVerified);
            Assert.True(reloaded.IsVerifiedStudent);
        });
    }

    // =========================================================================
    // M1: Concurrent password reset consumes token strictly once (no lock during PBKDF2)
    // =========================================================================

    [Fact]
    public async Task M1_ConcurrentPasswordReset_ConsumesTokenStrictlyOnceWithNoServerErrors()
    {
        using var setupClient = fixture.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(setupClient);

        Assert.Equal(HttpStatusCode.OK, (await setupClient.PostAsJsonAsync(
            "/api/auth/forgot-password",
            new ForgotPasswordRequest(email))).StatusCode);
        var resetCode = fixture.EmailSender.ExtractLatestSixDigitCode(email);

        var tasks = Enumerable.Range(0, 5).Select(async idx =>
        {
            using var c = fixture.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(
                email, resetCode, $"Concurrent!Pass202{idx}"));
        }).ToArray();

        var responses = await Task.WhenAll(tasks);

        // Strictly 1 request succeeds (200); the other 4 fail validation (400); ZERO 500s
        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(4, responses.Count(r => r.StatusCode == HttpStatusCode.BadRequest));
        Assert.DoesNotContain(responses, r => (int)r.StatusCode >= 500);
    }

    // =========================================================================
    // M2: Anti-enumeration equivalence (locked login, resend cooldown, verified vs unknown)
    // =========================================================================

    [Fact]
    public async Task M2_AntiEnumeration_ReturnsIdenticalResponsesForResendAndLockedLogin()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 8, 1, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var unverifiedEmail = $"unver.{tag}@ogr.iu.edu.tr";
        var verifiedEmail = $"ver.{tag}@ogr.iu.edu.tr";
        var unknownEmail = $"unknown.{tag}@ogr.iu.edu.tr";

        // Register unverified account (now inside 60s cooldown)
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync(
            "/api/auth/register", new RegisterRequest("Unverified", unverifiedEmail, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"))).StatusCode);

        // Register & verify second account
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync(
            "/api/auth/register", new RegisterRequest("Verified", verifiedEmail, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"))).StatusCode);
        var verOtp = fakeEmail.ExtractLatestSixDigitCode(verifiedEmail);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/verify-email", new VerifyEmailRequest(verifiedEmail, verOtp))).StatusCode);

        // Compare resend responses across unverified-in-cooldown vs verified vs unknown
        var resendCooldownResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(unverifiedEmail));
        var resendVerifiedResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(verifiedEmail));
        var resendUnknownResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(unknownEmail));

        Assert.Equal(HttpStatusCode.OK, resendCooldownResp.StatusCode);
        Assert.Equal(HttpStatusCode.OK, resendVerifiedResp.StatusCode);
        Assert.Equal(HttpStatusCode.OK, resendUnknownResp.StatusCode);

        var bodyCooldown = await resendCooldownResp.Content.ReadAsStringAsync();
        var bodyVerified = await resendVerifiedResp.Content.ReadAsStringAsync();
        var bodyUnknown = await resendUnknownResp.Content.ReadAsStringAsync();
        Assert.Equal(bodyUnknown, bodyCooldown);
        Assert.Equal(bodyUnknown, bodyVerified);
        // No second email was sent during cooldown
        Assert.Single(fakeEmail.GetAllFor(unverifiedEmail));

        // Lock verified account via 5 wrong passwords and compare locked response vs unknown email response
        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(
                "/api/auth/login", new LoginRequest(verifiedEmail, "Wrong!Pass123"))).StatusCode);
        }

        var lockedLoginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(verifiedEmail, StrongPassword));
        var unknownLoginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(unknownEmail, StrongPassword));

        Assert.Equal(HttpStatusCode.Unauthorized, lockedLoginResp.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unknownLoginResp.StatusCode);

        using var lockedJson = JsonDocument.Parse(await lockedLoginResp.Content.ReadAsStringAsync());
        using var unknownJson = JsonDocument.Parse(await unknownLoginResp.Content.ReadAsStringAsync());
        Assert.Equal(unknownJson.RootElement.GetProperty("title").GetString(), lockedJson.RootElement.GetProperty("title").GetString());
        Assert.Equal(unknownJson.RootElement.GetProperty("detail").GetString(), lockedJson.RootElement.GetProperty("detail").GetString());
    }

    // =========================================================================
    // M3: Strict ASCII email validation (Turkish chars, homoglyphs, IDN, subdomains)
    // =========================================================================

    [Theory]
    [InlineData("alİ@ogr.iu.edu.tr")]            // Turkish dotted capital I in local part
    [InlineData("miray.yığıt@ogr.iu.edu.tr")]    // Turkish characters in local part
    [InlineData("şebnem@ogr.iu.edu.tr")]         // Turkish s-cedilla
    [InlineData("st\u0430ff@ogr.iu.edu.tr")]     // Cyrillic 'а' homoglyph in local part
    [InlineData("student\u212A@ogr.iu.edu.tr")]  // Unicode Kelvin Sign U+212A (folds to ASCII 'k' in ToLowerInvariant)
    [InlineData("\u212Aelvin@istanbul.edu.tr")]  // Unicode Kelvin Sign U+212A leading character
    [InlineData("st\u017Fudent@ogr.iu.edu.tr")]  // Unicode Latin Small Letter Long S U+017F
    [InlineData("\u212Bngstrom@ogr.iu.edu.tr")]  // Unicode Angstrom Sign U+212B
    [InlineData("\uFF53tudent@ogr.iu.edu.tr")]   // Fullwidth Latin small letter 'ｓ'
    [InlineData("student@istanbul.ed\u00FC.tr")] // Non-ASCII domain character
    [InlineData("student@sub.ogr.iu.edu.tr")]    // Subdomain bypass attempt
    [InlineData("student@ogr.iu.edu.tr.evil.org")] // Malicious suffix bypass
    public async Task M3_UniversityEmailValidator_RejectsNonAsciiUnicodeHomoglyphsAndDomainBypasses(string badEmail)
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var validator = scope.ServiceProvider.GetRequiredService<IUniversityEmailValidator>();
        Assert.False(validator.ValidateUniversityEmail(badEmail).IsValid);

        using var client = fixture.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "ASCII Check", badEmail, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        var content = await resp.Content.ReadAsStringAsync();
        Assert.DoesNotContain("23514", content, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("UPPER.CASE@OGR.IU.EDU.TR", "upper.case@ogr.iu.edu.tr")]
    [InlineData("  MIXED.Staff@ISTANBUL.EDU.TR ", "mixed.staff@istanbul.edu.tr")]
    public void M3_UniversityEmailValidator_NormalizesValidUppercaseAsciiUniversityEmails(
        string input,
        string expectedNormalized)
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var validator = scope.ServiceProvider.GetRequiredService<IUniversityEmailValidator>();

        var result = validator.ValidateUniversityEmail(input);
        Assert.True(result.IsValid);
        Assert.Equal(expectedNormalized, result.NormalizedEmail);
    }

    // =========================================================================
    // M4 + L3: SMTP failure during registration allows immediate resend & generic error copy
    // =========================================================================

    [Fact]
    public async Task M4_L3_SmtpFailureOnRegister_CompensatesTokenAllowsImmediateResendAndUsesGenericErrorCopy()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 8, 2, 10, 0, 0, TimeSpan.Zero));
        var flakySender = new FakeEmailSender { SimulateFailure = true };
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: flakySender,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"flaky.{tag}@ogr.iu.edu.tr";

        // Registration commits user, fails SMTP, compensates token, returns 503 with generic email message
        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "Flaky SMTP Student", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, regResp.StatusCode);
        var regErrorBody = await regResp.Content.ReadAsStringAsync();
        Assert.Contains("Unable to deliver the email right now", regErrorBody, StringComparison.Ordinal);
        Assert.DoesNotContain("Simulated SMTP transport failure", regErrorBody, StringComparison.Ordinal);

        // SMTP recovers -> immediate resend (0 seconds elapsed, NO cooldown block!) sends fresh OTP
        flakySender.SimulateFailure = false;
        var resendResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(email));
        Assert.Equal(HttpStatusCode.OK, resendResp.StatusCode);
        Assert.Single(flakySender.GetAllFor(email));

        var freshOtp = flakySender.ExtractLatestSixDigitCode(email);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/verify-email", new VerifyEmailRequest(email, freshOtp))).StatusCode);

        // Verify password-reset SMTP failure also uses generic message (never "verification email")
        flakySender.SimulateFailure = true;
        var forgotResp = await client.PostAsJsonAsync("/api/auth/forgot-password", new ForgotPasswordRequest(email));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, forgotResp.StatusCode);
        var forgotBody = await forgotResp.Content.ReadAsStringAsync();
        Assert.DoesNotContain("verification email", forgotBody, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("Unable to deliver the email right now", forgotBody, StringComparison.Ordinal);
    }

    // =========================================================================
    // M5: VerifiedUser policy & JwtCurrentUserContext request-scoped caching
    // =========================================================================

    [Fact]
    public async Task M5_VerifiedUserPolicyRequiresVerifiedClaimAndJwtCurrentUserContextReusesValidatedSnapshot()
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var authzService = scope.ServiceProvider.GetRequiredService<IAuthorizationService>();

        var unverifiedPrincipal = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("sub", Guid.NewGuid().ToString()), new Claim(TokenService.EmailVerifiedClaimType, "false")],
            "Bearer", "sub", "role"));
        var verifiedPrincipal = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim("sub", Guid.NewGuid().ToString()), new Claim(TokenService.EmailVerifiedClaimType, "true")],
            "Bearer", "sub", "role"));

        Assert.False((await authzService.AuthorizeAsync(unverifiedPrincipal, AuthorizationPolicies.VerifiedUser)).Succeeded);
        Assert.True((await authzService.AuthorizeAsync(verifiedPrincipal, AuthorizationPolicies.VerifiedUser)).Succeeded);

        // Prove JwtCurrentUserContext uses request-scoped HttpContext.Items snapshot without querying DB
        var fakeUserId = Guid.CreateVersion7(); // intentionally NOT in DB
        var httpContext = new DefaultHttpContext
        {
            User = new ClaimsPrincipal(new ClaimsIdentity(
                [
                    new Claim("sub", fakeUserId.ToString()),
                    new Claim(TokenService.TokenVersionClaimType, "3"),
                    new Claim(TokenService.EmailVerifiedClaimType, "true")
                ],
                "Bearer", "sub", "role"))
        };
        httpContext.Items[ValidatedAuthUser.HttpContextItemKey] = new ValidatedAuthUser(
            fakeUserId, IsActive: true, IsEmailVerified: true, TokenVersion: 3, Role: UserRole.Student);

        var accessor = new HttpContextAccessor { HttpContext = httpContext };
        var dbContext = scope.ServiceProvider.GetRequiredService<IUShare.API.Data.ApplicationDbContext>();
        var opts = scope.ServiceProvider.GetRequiredService<Microsoft.Extensions.Options.IOptions<AuthSecurityOptions>>();
        var userContext = new JwtCurrentUserContext(accessor, dbContext, opts);

        var resolvedId = await userContext.GetRequiredUserIdAsync();
        Assert.Equal(fakeUserId, resolvedId);
    }

    // =========================================================================
    // L1: Lockout expiration recovery resets FailedLoginCount
    // =========================================================================

    [Fact]
    public async Task L1_LockoutExpirationRecovery_ResetsFailedCountSoOneTypoDoesNotImmediatelyRelock()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 8, 3, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fakeEmail);

        // 5 failures trigger 15-minute lockout
        for (var i = 0; i < 5; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(
                "/api/auth/login", new LoginRequest(email, "Wrong!Pass123"))).StatusCode);
        }

        // Advance past 15-minute lockout window
        clock.Advance(TimeSpan.FromMinutes(16));

        // 1 wrong password after lockout expiry MUST reset FailedLoginCount to 1 (NOT re-lock at 6!)
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, "Wrong!Pass123"))).StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.Equal(1, user.FailedLoginCount);
            Assert.Null(user.LockoutEndUtc);
        });

        // Next login with correct password succeeds cleanly
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, StrongPassword))).StatusCode);
    }

    // =========================================================================
    // L2: ClampAtOrAfter unit edge cases
    // =========================================================================

    [Fact]
    public void L2_ClampAtOrAfter_EnforcesMonotonicFloor()
    {
        var floor = new DateTime(2026, 8, 4, 12, 0, 0, DateTimeKind.Utc);
        Assert.Equal(floor, AuthService.ClampAtOrAfter(floor.AddMilliseconds(-5), floor));
        Assert.Equal(floor, AuthService.ClampAtOrAfter(floor, floor));
        Assert.Equal(floor.AddSeconds(1), AuthService.ClampAtOrAfter(floor.AddSeconds(1), floor));
    }

    // =========================================================================
    // L4 + L5: Missing edge-case tests (reset expiry/max-attempts/unverified,
    //          live JWT deactivation & role demotion, session cap, OTP/refresh
    //          rate limits + spoofed X-Forwarded-For, ConsoleEmailSender Prod refusal)
    // =========================================================================

    [Fact]
    public async Task L4_PasswordReset_ExpiredOtpMaxAttemptsRevocationAndUnverifiedAccountRejection()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 8, 5, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fakeEmail);

        // 1. Expired reset OTP rejected and revoked
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/forgot-password", new ForgotPasswordRequest(email))).StatusCode);
        var firstResetCode = fakeEmail.ExtractLatestSixDigitCode(email);

        clock.Advance(TimeSpan.FromMinutes(16));
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(email, firstResetCode, NewStrongPassword))).StatusCode);

        // 2. Fresh reset OTP -> 5 wrong attempts revoke token so real code no longer works
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/forgot-password", new ForgotPasswordRequest(email))).StatusCode);
        var secondResetCode = fakeEmail.ExtractLatestSixDigitCode(email);
        var wrongCode = secondResetCode == "000000" ? "111111" : "000000";

        for (var attempt = 1; attempt <= 5; attempt++)
        {
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(
                "/api/auth/reset-password", new ResetPasswordRequest(email, wrongCode, NewStrongPassword))).StatusCode);
        }

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(email, secondResetCode, NewStrongPassword))).StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            var latest = await db.PasswordResetTokens.AsNoTracking()
                .Where(t => t.UserId == user.Id)
                .OrderByDescending(t => t.CreatedAtUtc)
                .FirstAsync();
            Assert.Equal(5, latest.AttemptCount);
            Assert.NotNull(latest.RevokedAtUtc);
            Assert.Null(latest.ConsumedAtUtc);
        });

        // 3. L5: Unverified account cannot complete password reset even if a reset token exists
        var tag = Guid.NewGuid().ToString("N")[..10];
        var unverifiedEmail = $"l5.{tag}@ogr.iu.edu.tr";
        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync(
            "/api/auth/register", new RegisterRequest("L5 Unverified", unverifiedEmail, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"))).StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var u = await db.Users.SingleAsync(x => x.Email == unverifiedEmail);
            var tokenId = Guid.CreateVersion7();
            using var scope = factory.Services.CreateScope();
            var tokenSvc = scope.ServiceProvider.GetRequiredService<ITokenService>();
            var now = clock.GetUtcNow().UtcDateTime;
            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                Id = tokenId,
                UserId = u.Id,
                TokenHash = tokenSvc.HashOtp(TokenService.PasswordResetOtpPurpose, tokenId, u.Id, "987654"),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(15)
            });
            await db.SaveChangesAsync();
        });

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(unverifiedEmail, "987654", NewStrongPassword))).StatusCode);
    }

    [Fact]
    public async Task L4_LiveAccountDeactivationAndAdminDemotion_ImmediatelyAffectExistingUnexpiredJwt()
    {
        using var anonClient = fixture.CreateClient();
        var (ownerEmail, _) = await RegisterAndVerifyAsync(anonClient);
        var (borrowerEmail, _) = await RegisterAndVerifyAsync(anonClient);
        var (adminEmail, _) = await RegisterAndVerifyAsync(anonClient);

        await fixture.ExecuteDbAsync(async db =>
        {
            var admin = await db.Users.SingleAsync(u => u.Email == adminEmail);
            admin.Role = UserRole.Admin;
            await db.SaveChangesAsync();
        });

        var ownerSession = (await (await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(ownerEmail, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        var borrowerSession = (await (await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(borrowerEmail, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        var adminSession = (await (await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(adminEmail, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        using var ownerClient = fixture.CreateAuthenticatedClient(ownerSession.AccessToken);
        using var borrowerClient = fixture.CreateAuthenticatedClient(borrowerSession.AccessToken);
        using var adminClient = fixture.CreateAuthenticatedClient(adminSession.AccessToken);

        // Set up disputed transaction
        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Demotion Test Item", "Lab kit", ListingCategory.Other, ListingType.Rent,
            ListingCondition.Used, 50m, "TRY", false, RentalPeriod.Daily, "1 day", 1, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
        var req = (await (await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 1, "1 day", "Please")))
            .Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var approved = (await (await ownerClient.PostAsJsonAsync($"/api/borrow-requests/{req.Id}/approve",
            new ApproveBorrowRequestRequest("OK", 50m, "Beyazıt", DateTime.UtcNow.AddDays(1), null)))
            .Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/handover",
            new RecordHandoverRequest("Beyazıt", DateTime.UtcNow.AddDays(1), null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await borrowerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Dispute"))).StatusCode);

        // Demote Admin -> Student in DB while their existing JWT (still carrying role=Admin) is unexpired
        await fixture.ExecuteDbAsync(async db =>
        {
            var admin = await db.Users.SingleAsync(u => u.Email == adminEmail);
            admin.Role = UserRole.Student;
            await db.SaveChangesAsync();
        });

        // Demoted user's unexpired JWT can still access /api/auth/me (as Student) but CANNOT resolve dispute (403)
        var meAfterDemotion = await adminClient.GetFromJsonAsync<UserProfileDto>("/api/auth/me", PostgresTestFixture.JsonOptions);
        Assert.Equal(UserRole.Student, meAfterDemotion!.Role);

        Assert.Equal(HttpStatusCode.Forbidden, (await adminClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Stale admin token"))).StatusCode);

        // Deactivate account in DB while JWT is unexpired -> immediately rejected with 401
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Email == adminEmail);
            user.IsActive = false;
            await db.SaveChangesAsync();
        });

        Assert.Equal(HttpStatusCode.Unauthorized, (await adminClient.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task L4_MaxActiveRefreshTokensPerUser_EvictsOldestSessionWhenCapExceeded()
    {
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:MaxActiveRefreshTokensPerUser"] = "2",
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100",
                ["AuthSecurity:RefreshRateLimitPermits"] = "100"
            },
            fakeEmailSender: fixture.EmailSender);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client);

        var session1 = (await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword, "Device 1")))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        var session2 = (await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword, "Device 2")))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        var session3 = (await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword, "Device 3")))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        // Oldest session (session1) must be revoked with SessionLimitExceeded; sessions 2 and 3 remain active
        await fixture.ExecuteDbAsync(async db =>
        {
            var tokens = await db.RefreshTokens.AsNoTracking()
                .Where(rt => rt.UserId == session1.User.Id)
                .OrderBy(rt => rt.CreatedAtUtc)
                .ToListAsync();

            Assert.Equal(3, tokens.Count);
            Assert.NotNull(tokens[0].RevokedAtUtc);
            Assert.Equal("SessionLimitExceeded", tokens[0].RevokedReason);
            Assert.Null(tokens[1].RevokedAtUtc);
            Assert.Null(tokens[2].RevokedAtUtc);
        });

        // Session 1 can no longer refresh; session 3 refreshes cleanly
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(
            "/api/auth/refresh", new RefreshTokenRequest(session1.RefreshToken))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/refresh", new RefreshTokenRequest(session3.RefreshToken))).StatusCode);
    }

    [Fact]
    public async Task L4_OtpAndRefreshRateLimits_EnforceLimitsAndCannotBeBypassedWithSpoofedXForwardedFor()
    {
        await using var prodFactory = fixture.CreateFactoryForEnvironment("Production");
        using var prodClient = prodFactory.CreateClient();

        // OTP rate limit default = 10 / 5 min; spoof X-Forwarded-For on every request
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add("X-Forwarded-For", $"198.51.100.{i}");
            using var resp = await prodClient.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var throttledOtpReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            throttledOtpReq.Headers.Add("X-Forwarded-For", "203.0.113.11");
            using var throttledOtpResp = await prodClient.SendAsync(throttledOtpReq);
            Assert.Equal(HttpStatusCode.TooManyRequests, throttledOtpResp.StatusCode);
        }

        // Refresh rate limit default = 30 / 5 min; spoof X-Forwarded-For on every request
        for (var i = 1; i <= 30; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh")
            {
                Content = JsonContent.Create(new RefreshTokenRequest(""))
            };
            req.Headers.Add("X-Forwarded-For", $"192.0.2.{i}");
            using var resp = await prodClient.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var throttledRefreshReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh")
        {
            Content = JsonContent.Create(new RefreshTokenRequest(""))
        })
        {
            throttledRefreshReq.Headers.Add("X-Forwarded-For", "203.0.113.31");
            using var throttledRefreshResp = await prodClient.SendAsync(throttledRefreshReq);
            Assert.Equal(HttpStatusCode.TooManyRequests, throttledRefreshResp.StatusCode);
        }
    }

    [Fact]
    public async Task L4_ConsoleEmailSender_RefusesExecutionInProductionEnvironment()
    {
        var sender = new ConsoleEmailSender(
            new StubHostEnvironment("Production"),
            NullLogger<ConsoleEmailSender>.Instance);

        await Assert.ThrowsAsync<InvalidOperationException>(() => sender.SendAsync(new EmailMessage(
            "student@ogr.iu.edu.tr", "Student", "Subject", "<p>Body</p>", "Body")));
    }

    // =========================================================================
    // Final Acceptance Tests: Login Concurrency, Additional Password Reset,
    // Compensated Verification Token Rejection, and Trusted Proxy X-Forwarded-For
    // =========================================================================

    [Fact]
    public async Task Acceptance_ConcurrentFailedLogins_EnforceExactLockoutThresholdWithoutOverIncrement()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 1, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var setupClient = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(setupClient, fakeEmail);

        // Drive account to 3/5 failures first
        for (var i = 0; i < 3; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await setupClient.PostAsJsonAsync(
                "/api/auth/login", new LoginRequest(email, "Wrong!Pass123"))).StatusCode);
        }

        // Launch 6 simultaneous failed login attempts crossing the 5-attempt lockout threshold
        var concurrentTasks = Enumerable.Range(0, 6).Select(async _ =>
        {
            using var c = factory.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Wrong!Pass123"));
        }).ToArray();

        var responses = await Task.WhenAll(concurrentTasks);

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode));
        Assert.DoesNotContain(responses, r => (int)r.StatusCode >= 500);

        // FOR UPDATE serialization guarantees FailedLoginCount stops at exactly 5 and LockoutEndUtc = now + 15m
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.Equal(5, user.FailedLoginCount);
            Assert.Equal(clock.GetUtcNow().UtcDateTime.AddMinutes(15), user.LockoutEndUtc);
        });

        // Correct password is now rejected while locked
        Assert.Equal(HttpStatusCode.Unauthorized, (await setupClient.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, StrongPassword))).StatusCode);
    }

    [Fact]
    public async Task Acceptance_SuccessfulLoginRacingWithFailedAttempts_PreservesStrictSerializability()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 2, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var setupClient = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(setupClient, fakeEmail);

        // Drive account to 4/5 failures (1 failure away from lockout)
        for (var i = 0; i < 4; i++)
        {
            Assert.Equal(HttpStatusCode.Unauthorized, (await setupClient.PostAsJsonAsync(
                "/api/auth/login", new LoginRequest(email, "Wrong!Pass123"))).StatusCode);
        }

        // Race 1 valid login against 4 wrong-password logins concurrently
        var validTask = Task.Run(async () =>
        {
            using var c = factory.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        });

        var invalidTasks = Enumerable.Range(0, 4).Select(_ => Task.Run(async () =>
        {
            using var c = factory.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Wrong!Pass123"));
        })).ToArray();

        await Task.WhenAll(invalidTasks.Append(validTask));

        var validResponse = await validTask;
        var invalidResponses = await Task.WhenAll(invalidTasks);

        Assert.All(invalidResponses, r => Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode));
        Assert.True(validResponse.StatusCode is HttpStatusCode.OK or HttpStatusCode.Unauthorized);

        // Strictly two serializable DB end-states exist depending on whether the valid login or a failure acquired FOR UPDATE first:
        // (A) Valid login ran first: 200 OK, 1 active refresh token, FailedLoginCount reset to 0 then incremented by 4 failures -> 4, unlocked.
        // (B) A failure ran first: 5th failure locked the account -> valid login rejected with 401, 0 refresh tokens, FailedLoginCount == 5, locked.
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            var activeRefreshCount = await db.RefreshTokens.CountAsync(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null);

            if (validResponse.StatusCode == HttpStatusCode.OK)
            {
                Assert.Equal(1, activeRefreshCount);
                Assert.Equal(4, user.FailedLoginCount);
                Assert.Null(user.LockoutEndUtc);
                Assert.NotNull(user.LastLoginAtUtc);
            }
            else
            {
                Assert.Equal(0, activeRefreshCount);
                Assert.Equal(5, user.FailedLoginCount);
                Assert.Equal(clock.GetUtcNow().UtcDateTime.AddMinutes(15), user.LockoutEndUtc);
                Assert.Null(user.LastLoginAtUtc);
            }
        });
    }

    [Fact]
    public async Task Acceptance_LoginRacingWithResetPassword_RejectsStaleOldPasswordSnapshotWithoutDeadlock()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 3, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        var barrier = new LoginVerifyBarrier();

        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock,
            configureTestServices: services =>
            {
                services.RemoveAll<IPasswordHasher<User>>();
                services.AddSingleton<IPasswordHasher<User>>(sp =>
                {
                    var hasherOpts = sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<PasswordHasherOptions>>();
                    return new BarrierPasswordHasher(new PasswordHasher<User>(hasherOpts), barrier);
                });
            });

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fakeEmail);

        // Issue a password reset OTP before triggering the deterministic Login Phase 1 <-> Reset race
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/forgot-password", new ForgotPasswordRequest(email))).StatusCode);
        var resetCode = fakeEmail.ExtractLatestSixDigitCode(email);

        // Arm the barrier so LoginAsync pauses inside Phase 1 VerifyHashedPassword (AFTER reading old PasswordHash snapshot)
        barrier.ArmForEmail(email);

        var staleLoginTask = Task.Run(async () =>
        {
            using var loginClient = factory.CreateClient();
            return await loginClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        });

        // Wait deterministically until LoginAsync is paused inside VerifyHashedPassword
        await barrier.WaitUntilVerifyEnteredAsync(TimeSpan.FromSeconds(10));

        // Execute ResetPasswordAsync to completion while LoginAsync is paused in VerifyHashedPassword.
        // Completing without deadlock ALSO proves LoginAsync holds NO PostgreSQL FOR UPDATE lock during PBKDF2!
        var resetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(
            email, resetCode, NewStrongPassword));
        Assert.Equal(HttpStatusCode.OK, resetResp.StatusCode);

        // Release LoginAsync into Phase 2 (FOR UPDATE): it must detect PasswordHash changed and reject with 401
        barrier.ReleaseVerify();

        var staleLoginResp = await staleLoginTask;
        Assert.Equal(HttpStatusCode.Unauthorized, staleLoginResp.StatusCode);

        // Verify DB state: zero refresh tokens issued, FailedLoginCount remained 0 (stale check discarded cleanly), TokenVersion bumped
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.Equal(0, user.FailedLoginCount);
            Assert.Null(user.LockoutEndUtc);
            Assert.Equal(1, user.TokenVersion);

            var tokenCount = await db.RefreshTokens.CountAsync(rt => rt.UserId == user.Id);
            Assert.Equal(0, tokenCount);
        });

        // New password signs in cleanly; old password continues to fail
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, StrongPassword))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, NewStrongPassword))).StatusCode);
    }

    [Fact]
    public async Task Acceptance_PasswordReset_RejectsInactiveAccountEvenWithValidSeededOtp()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 4, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fakeEmail);

        string originalHash = string.Empty;
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Email == email);
            originalHash = user.PasswordHash!;
            user.IsActive = false;

            var tokenId = Guid.CreateVersion7();
            using var scope = factory.Services.CreateScope();
            var tokenSvc = scope.ServiceProvider.GetRequiredService<ITokenService>();
            var now = clock.GetUtcNow().UtcDateTime;

            db.PasswordResetTokens.Add(new PasswordResetToken
            {
                Id = tokenId,
                UserId = user.Id,
                TokenHash = tokenSvc.HashOtp(TokenService.PasswordResetOtpPurpose, tokenId, user.Id, "246810"),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(15)
            });

            await db.SaveChangesAsync();
        });

        var resetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(
            email, "246810", NewStrongPassword));
        Assert.Equal(HttpStatusCode.BadRequest, resetResp.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.Equal(originalHash, user.PasswordHash);
            Assert.Equal(0, user.TokenVersion);

            var token = await db.PasswordResetTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.Null(token.ConsumedAtUtc);
            Assert.Equal(0, token.AttemptCount);
        });
    }

    [Fact]
    public async Task Acceptance_PasswordReset_ConcurrentInvalidOtpAttempts_EnforceExactMaxAttemptsAndRevokeToken()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 5, 10, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var setupClient = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(setupClient, fakeEmail);

        Assert.Equal(HttpStatusCode.OK, (await setupClient.PostAsJsonAsync(
            "/api/auth/forgot-password", new ForgotPasswordRequest(email))).StatusCode);
        var realCode = fakeEmail.ExtractLatestSixDigitCode(email);
        var wrongCode = realCode == "000000" ? "111111" : "000000";

        // Fire 7 simultaneous wrong OTP attempts (max is 5)
        var tasks = Enumerable.Range(0, 7).Select(async _ =>
        {
            using var c = factory.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(
                email, wrongCode, NewStrongPassword));
        }).ToArray();

        var responses = await Task.WhenAll(tasks);

        Assert.All(responses, r => Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode));
        Assert.DoesNotContain(responses, r => (int)r.StatusCode >= 500);

        // FOR UPDATE guarantees AttemptCount is strictly 5 (no lost increments, no over-increment after revocation)
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            var token = await db.PasswordResetTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.Equal(5, token.AttemptCount);
            Assert.NotNull(token.RevokedAtUtc);
            Assert.Null(token.ConsumedAtUtc);
        });

        // Submitting the real code after revocation MUST fail
        Assert.Equal(HttpStatusCode.BadRequest, (await setupClient.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(email, realCode, NewStrongPassword))).StatusCode);
    }

    [Fact]
    public async Task Acceptance_ForgotPassword_AllowsImmediateRetryAfterSmtpFailureAndRecovery()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 6, 10, 0, 0, TimeSpan.Zero));
        var flakySender = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100"
            },
            fakeEmailSender: flakySender,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, flakySender);

        // Simulate transient SMTP failure on forgot-password -> 503 + token compensated
        flakySender.SimulateFailure = true;
        var failedForgot = await client.PostAsJsonAsync("/api/auth/forgot-password", new ForgotPasswordRequest(email));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, failedForgot.StatusCode);
        var failedResetCode = flakySender.ExtractLatestFailedSixDigitCode(email);

        // Compensated password-reset token MUST NOT be consumable
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(email, failedResetCode, NewStrongPassword))).StatusCode);

        // SMTP recovers -> immediate retry at t+0s (NO clock advance, NO cooldown block) dispatches fresh reset OTP
        flakySender.SimulateFailure = false;
        var retryForgot = await client.PostAsJsonAsync("/api/auth/forgot-password", new ForgotPasswordRequest(email));
        Assert.Equal(HttpStatusCode.OK, retryForgot.StatusCode);

        var freshResetCode = flakySender.ExtractLatestSixDigitCode(email);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/reset-password", new ResetPasswordRequest(email, freshResetCode, NewStrongPassword))).StatusCode);

        // Login with new password succeeds
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/login", new LoginRequest(email, NewStrongPassword))).StatusCode);
    }

    [Fact]
    public async Task Acceptance_CompensatedVerificationToken_CannotBeConsumed()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 9, 7, 10, 0, 0, TimeSpan.Zero));
        var failingSender = new FakeEmailSender { SimulateFailure = true };
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: failingSender,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"comp.{tag}@ogr.iu.edu.tr";

        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "Compensated Token Check", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, regResp.StatusCode);

        var compensatedCode = failingSender.ExtractLatestFailedSixDigitCode(email);

        // Explicitly submit the compensated OTP -> MUST be rejected with 400
        var verifyResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, compensatedCode));
        Assert.Equal(HttpStatusCode.BadRequest, verifyResp.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.False(user.IsEmailVerified);
            Assert.Null(user.EmailVerifiedAtUtc);

            var token = await db.EmailVerificationTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.NotNull(token.RevokedAtUtc);
            Assert.Null(token.ConsumedAtUtc);
            Assert.Equal(0, token.AttemptCount);
        });
    }

    [Fact]
    public async Task Acceptance_ForwardedHeaders_RespectsXForwardedForOnlyFromExplicitlyTrustedProxy()
    {
        const string trustedProxyIp = "10.0.0.10";
        const string untrustedDirectClientIp = "203.0.113.50";

        await using var factory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["ReverseProxy:KnownProxies:0"] = trustedProxyIp
            },
            configureTestServices: services =>
            {
                services.AddSingleton<IStartupFilter, TestRemoteIpStartupFilter>();
            });

        using var client = factory.CreateClient();

        // 1. Untrusted direct client (203.0.113.50) rotates X-Forwarded-For on every request -> IGNORED -> 11th request hits 429
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add(TestRemoteIpStartupFilter.HeaderName, untrustedDirectClientIp);
            req.Headers.Add("X-Forwarded-For", $"198.51.100.{i}");
            using var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var untrusted11 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            untrusted11.Headers.Add(TestRemoteIpStartupFilter.HeaderName, untrustedDirectClientIp);
            untrusted11.Headers.Add("X-Forwarded-For", "198.51.100.99");
            using var resp = await client.SendAsync(untrusted11);
            Assert.Equal(HttpStatusCode.TooManyRequests, resp.StatusCode);
        }

        // 2. Trusted proxy (10.0.0.10): Client A (198.51.100.1) exhausts its 10/5m quota -> 11th hits 429
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxyIp);
            req.Headers.Add("X-Forwarded-For", "198.51.100.1");
            using var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var clientA11 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            clientA11.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxyIp);
            clientA11.Headers.Add("X-Forwarded-For", "198.51.100.1");
            using var resp = await client.SendAsync(clientA11);
            Assert.Equal(HttpStatusCode.TooManyRequests, resp.StatusCode);
        }

        // 3. Trusted proxy (10.0.0.10): Distinct Client B (198.51.100.2) gets its own bucket -> NOT throttled (400, not 429)
        using (var clientB1 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            clientB1.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxyIp);
            clientB1.Headers.Add("X-Forwarded-For", "198.51.100.2");
            using var resp = await client.SendAsync(clientB1);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        // 4. ForwardLimit = 1 anti-spoofing: Client C sends spoofed rotating leftmost IP behind trusted proxy appending real IP (198.51.100.3)
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxyIp);
            req.Headers.Add("X-Forwarded-For", $"192.0.2.{i}, 198.51.100.3");
            using var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var clientC11 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            clientC11.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxyIp);
            clientC11.Headers.Add("X-Forwarded-For", "192.0.2.99, 198.51.100.3");
            using var resp = await client.SendAsync(clientC11);
            Assert.Equal(HttpStatusCode.TooManyRequests, resp.StatusCode);
        }
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private async Task<(string Email, string OtpCode)> RegisterAndVerifyAsync(
        HttpClient client,
        FakeEmailSender? emailSender = null)
    {
        var sender = emailSender ?? fixture.EmailSender;
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"remed.{tag}@ogr.iu.edu.tr";

        Assert.Equal(HttpStatusCode.Created, (await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            $"Student {tag}", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"))).StatusCode);
        var otp = sender.ExtractLatestSixDigitCode(email);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync(
            "/api/auth/verify-email", new VerifyEmailRequest(email, otp))).StatusCode);

        return (email, otp);
    }

    private sealed class MutableTimeProvider(DateTimeOffset initialUtc) : TimeProvider
    {
        private DateTimeOffset _currentUtc = initialUtc;

        public override DateTimeOffset GetUtcNow() => _currentUtc;

        public void Advance(TimeSpan delta) => _currentUtc = _currentUtc.Add(delta);
    }

    private sealed class StubHostEnvironment(string environmentName) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = environmentName;
        public string ApplicationName { get; set; } = "IUShare.API";
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class LoginVerifyBarrier
    {
        private readonly object _gate = new();
        private string? _targetEmail;
        private TaskCompletionSource<bool> _verifyEntered = new(TaskCreationOptions.RunContinuationsAsynchronously);
        private TaskCompletionSource<bool> _releaseVerify = new(TaskCreationOptions.RunContinuationsAsynchronously);

        public void ArmForEmail(string email)
        {
            lock (_gate)
            {
                _targetEmail = email;
                _verifyEntered = new(TaskCreationOptions.RunContinuationsAsynchronously);
                _releaseVerify = new(TaskCreationOptions.RunContinuationsAsynchronously);
            }
        }

        public bool TryPauseIfTargeted(string? email)
        {
            TaskCompletionSource<bool>? entered;
            TaskCompletionSource<bool>? release;

            lock (_gate)
            {
                if (_targetEmail is null || !string.Equals(_targetEmail, email, StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }

                _targetEmail = null;
                entered = _verifyEntered;
                release = _releaseVerify;
            }

            entered.TrySetResult(true);
            release.Task.Wait(TimeSpan.FromSeconds(15));
            return true;
        }

        public Task WaitUntilVerifyEnteredAsync(TimeSpan timeout) =>
            _verifyEntered.Task.WaitAsync(timeout);

        public void ReleaseVerify() => _releaseVerify.TrySetResult(true);
    }

    private sealed class BarrierPasswordHasher(
        IPasswordHasher<User> inner,
        LoginVerifyBarrier barrier) : IPasswordHasher<User>
    {
        public string HashPassword(User user, string password) => inner.HashPassword(user, password);

        public PasswordVerificationResult VerifyHashedPassword(User user, string hashedPassword, string providedPassword)
        {
            var result = inner.VerifyHashedPassword(user, hashedPassword, providedPassword);
            barrier.TryPauseIfTargeted(user.Email);
            return result;
        }
    }

    private sealed class TestRemoteIpStartupFilter : IStartupFilter
    {
        public const string HeaderName = "X-Test-Remote-Ip";

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use(async (context, nextMiddleware) =>
            {
                if (context.Request.Headers.TryGetValue(HeaderName, out var ipValues) &&
                    IPAddress.TryParse(ipValues.ToString().Trim(), out var parsedIp))
                {
                    context.Connection.RemoteIpAddress = parsedIp;
                }

                await nextMiddleware();
            });

            next(app);
        };
    }
}
