using System.IdentityModel.Tokens.Jwt;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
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
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class AuthTests(PostgresTestFixture fixture)
{
    private const string StrongPassword = "IuShare!2026StrongPass";
    private const string NewStrongPassword = "IuShare!2027RotatedPass";

    // =========================================================================
    // 1. Registration
    // =========================================================================

    [Fact]
    public async Task Register_ValidUniversityEmails_NormalizesHashesCreatesUnverifiedUserAndSendsOtp()
    {
        using var client = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var rawEmail = $"  Student.{tag}@OGR.IU.EDU.TR  ";
        var expectedEmail = $"student.{tag}@ogr.iu.edu.tr";

        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "  Miray Destan  ",
            Email: rawEmail,
            Password: StrongPassword,
            Faculty: "İktisat Fakültesi",
            Department: "Yönetim Bilişim Sistemleri",
            Grade: "3. Sınıf",
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);

        var rawBody = await response.Content.ReadAsStringAsync();
        Assert.DoesNotContain(StrongPassword, rawBody, StringComparison.Ordinal);
        Assert.DoesNotContain("passwordHash", rawBody, StringComparison.OrdinalIgnoreCase);

        var dto = JsonSerializer.Deserialize<RegisterResponseDto>(rawBody, PostgresTestFixture.JsonOptions)!;
        Assert.Equal(expectedEmail, dto.Email);
        Assert.Equal("Miray Destan", dto.FullName);
        Assert.False(dto.IsEmailVerified);

        // Verify captured email contains 6-digit OTP and OTP was NOT exposed in HTTP response
        var capturedEmail = fixture.EmailSender.GetLatestFor(expectedEmail);
        Assert.NotNull(capturedEmail);
        var otpCode = fixture.EmailSender.ExtractLatestSixDigitCode(expectedEmail);
        Assert.DoesNotContain(otpCode, rawBody, StringComparison.Ordinal);
        Assert.Contains("Vefalaş", capturedEmail!.HtmlBody, StringComparison.Ordinal);
        Assert.Contains(otpCode, capturedEmail.HtmlBody, StringComparison.Ordinal);

        // Verify database state: unverified, Student role, hashed password, HMAC-hashed OTP (not plaintext or raw SHA-256)
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Id == dto.UserId);
            Assert.Equal(expectedEmail, user.Email);
            Assert.False(user.IsEmailVerified);
            Assert.Null(user.EmailVerifiedAtUtc);
            Assert.False(user.IsVerifiedStudent);
            Assert.True(user.IsActive);
            Assert.Equal(UserRole.Student, user.Role);
            Assert.False(string.IsNullOrWhiteSpace(user.PasswordHash));
            Assert.NotEqual(StrongPassword, user.PasswordHash);

            var token = await db.EmailVerificationTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.NotEqual(otpCode, token.TokenHash);
            var unsaltedSha256 = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(otpCode)));
            Assert.NotEqual(unsaltedSha256, token.TokenHash);

            using var scope = fixture.Factory.Services.CreateScope();
            var tokenService = scope.ServiceProvider.GetRequiredService<ITokenService>();
            Assert.True(tokenService.VerifyOtpHash(
                TokenService.EmailVerificationOtpPurpose, token.Id, user.Id, otpCode, token.TokenHash));
            // Separate purpose MUST NOT verify the same hash
            Assert.False(tokenService.VerifyOtpHash(
                TokenService.PasswordResetOtpPurpose, token.Id, user.Id, otpCode, token.TokenHash));
        });

        // Also verify istanbul.edu.tr domain with uppercase I (Turkish locale safety)
        var staffEmail = $"staff.{tag}@ISTANBUL.EDU.TR";
        var staffResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Istanbul Staff",
            Email: staffEmail,
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, staffResp.StatusCode);
        var staffDto = (await staffResp.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal($"staff.{tag}@istanbul.edu.tr", staffDto.Email);
    }

    [Theory]
    [InlineData("not-an-email")]
    [InlineData("student@gmail.com")]
    [InlineData("student@fake.ogr.iu.edu.tr")]
    [InlineData("student@ogr.iu.edu.tr.evil.com")]
    [InlineData("student+alias@ogr.iu.edu.tr")]
    public async Task Register_RejectsInvalidOrDisallowedEmailDomains(string badEmail)
    {
        using var client = fixture.CreateClient();
        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Bad Domain Student",
            Email: badEmail,
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Register_RejectsDuplicateEmailAndWeakPasswords()
    {
        using var client = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"dup.{tag}@ogr.iu.edu.tr";

        // Weak passwords rejected
        foreach (var weak in new[] { "short1!", "alllowercase123!", "ALLUPPERCASE123!", "NoDigitsHere!!", "NoSpecialChar123" })
        {
            var weakResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
                FullName: "Weak Password",
                Email: email,
                Password: weak,
                AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
            Assert.Equal(HttpStatusCode.BadRequest, weakResp.StatusCode);
        }

        // First registration succeeds
        var firstResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Original Student",
            Email: email,
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, firstResp.StatusCode);

        // Duplicate registration (case-insensitive) fails with 409 Conflict
        var dupResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Duplicate Student",
            Email: email.ToUpperInvariant(),
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);
    }

    [Fact]
    public async Task Register_WhenEmailDeliveryFails_RevokesUndeliveredTokenAndReturns503()
    {
        var failingSender = new FakeEmailSender { SimulateFailure = true };
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            fakeEmailSender: failingSender);
        using var client = factory.CreateClient();

        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"smtpfail.{tag}@ogr.iu.edu.tr";

        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "SMTP Fail Student",
            Email: email,
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);

        // Undelivered token must have been compensated (revoked) so no unusable active token remains
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            var activeCount = await db.EmailVerificationTokens.CountAsync(
                t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null);
            Assert.Equal(0, activeCount);
        });
    }

    // =========================================================================
    // 2. Email Verification, Cooldown, Attempts, Expiry & Concurrency
    // =========================================================================

    [Fact]
    public async Task EmailVerification_SucceedsOncePreventsReplayAndSetsConsistentTimestamp()
    {
        using var client = fixture.CreateClient();
        var (email, otp) = await RegisterStudentAsync(client);

        var verifyResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        // Verify email verification does NOT automatically grant IsVerifiedStudent (H1)
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.True(user.IsEmailVerified);
            Assert.NotNull(user.EmailVerifiedAtUtc);
            Assert.False(user.IsVerifiedStudent);

            var token = await db.EmailVerificationTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.NotNull(token.ConsumedAtUtc);
            Assert.Null(token.RevokedAtUtc);
        });

        // Replaying the same OTP fails
        var replayResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.BadRequest, replayResp.StatusCode);
    }

    [Fact]
    public async Task EmailVerification_IncorrectOtpIncrementsAttemptsAndRevokesAtMaxAttempts()
    {
        using var client = fixture.CreateClient();
        var (email, realOtp) = await RegisterStudentAsync(client);
        var wrongOtp = realOtp == "000000" ? "111111" : "000000";

        for (var attempt = 1; attempt <= 5; attempt++)
        {
            var resp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, wrongOtp));
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        // Token must now be revoked — even submitting the real OTP must fail
        var afterMaxResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, realOtp));
        Assert.Equal(HttpStatusCode.BadRequest, afterMaxResp.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.False(user.IsEmailVerified);
            var token = await db.EmailVerificationTokens.AsNoTracking().SingleAsync(t => t.UserId == user.Id);
            Assert.Equal(5, token.AttemptCount);
            Assert.NotNull(token.RevokedAtUtc);
            Assert.Null(token.ConsumedAtUtc);
        });
    }

    [Fact]
    public async Task EmailVerification_ExpiredOtpRejectedAndResendCooldownEnforced()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 7, 1, 12, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);
        using var client = factory.CreateClient();

        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"expiry.{tag}@ogr.iu.edu.tr";

        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "Expiry Student", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var firstOtp = fakeEmail.ExtractLatestSixDigitCode(email);

        // Immediate resend within 60s cooldown returns generic 200 OK (anti-enumeration) WITHOUT sending a second email
        var tooSoonResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(email));
        Assert.Equal(HttpStatusCode.OK, tooSoonResp.StatusCode);
        Assert.Single(fakeEmail.GetAllFor(email));

        // Advance past 15-minute expiration
        clock.Advance(TimeSpan.FromMinutes(16));

        var expiredResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, firstOtp));
        Assert.Equal(HttpStatusCode.BadRequest, expiredResp.StatusCode);

        // Resend now succeeds, issues new OTP, and verifies cleanly
        var resendResp = await client.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(email));
        Assert.Equal(HttpStatusCode.OK, resendResp.StatusCode);
        Assert.Equal(2, fakeEmail.GetAllFor(email).Count);
        var secondOtp = fakeEmail.ExtractLatestSixDigitCode(email);

        var verifyResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, secondOtp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);
    }

    [Fact]
    public async Task EmailVerification_ConcurrentResendRequests_MaintainSingleActiveTokenWithNoServerErrors()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 7, 2, 12, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"concurrent.resend.{tag}@ogr.iu.edu.tr";

        using (var regClient = factory.CreateClient())
        {
            var regResp = await regClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
                "Concurrent Resend Student", email, StrongPassword, AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));
            Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        }

        // Advance past cooldown so concurrent resends all race to issue a fresh token
        clock.Advance(TimeSpan.FromMinutes(2));

        var tasks = Enumerable.Range(0, 5).Select(async _ =>
        {
            using var c = factory.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/resend-verification", new ResendVerificationRequest(email));
        }).ToArray();

        var responses = await Task.WhenAll(tasks);

        // All 5 return identical anti-enumeration 200 OK; strictly 1 new email dispatched (total 2 including register); ZERO 500s
        Assert.All(responses, r => Assert.Equal(HttpStatusCode.OK, r.StatusCode));
        Assert.Equal(2, fakeEmail.GetAllFor(email).Count);

        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            var activeTokens = await db.EmailVerificationTokens.CountAsync(
                t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null);
            Assert.Equal(1, activeTokens);
        });
    }

    // =========================================================================
    // 3. Login, Lockout & JWT Validation
    // =========================================================================

    [Fact]
    public async Task Login_RejectsUnverifiedInactiveWrongCredentialsAndEnforcesLockout()
    {
        using var client = fixture.CreateClient();
        var (email, otp) = await RegisterStudentAsync(client);

        // Unknown email, wrong password, and unverified account MUST all return identical 401 generic error (M2)
        var unverifiedResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        var wrongPwResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Wrong!Pass123"));
        var unknownEmailResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("nobody999@ogr.iu.edu.tr", "Wrong!Pass123"));

        Assert.Equal(HttpStatusCode.Unauthorized, unverifiedResp.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, wrongPwResp.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unknownEmailResp.StatusCode);

        using var unverifiedDoc = JsonDocument.Parse(await unverifiedResp.Content.ReadAsStringAsync());
        using var wrongDoc = JsonDocument.Parse(await wrongPwResp.Content.ReadAsStringAsync());
        using var unknownDoc = JsonDocument.Parse(await unknownEmailResp.Content.ReadAsStringAsync());
        var expectedDetail = unknownDoc.RootElement.GetProperty("detail").GetString();
        Assert.Equal(expectedDetail, wrongDoc.RootElement.GetProperty("detail").GetString());
        Assert.Equal(expectedDetail, unverifiedDoc.RootElement.GetProperty("detail").GetString());

        // Verify email now
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp))).StatusCode);

        // 4 more failed attempts (total 5) trigger lockout
        for (var i = 0; i < 4; i++)
        {
            var failResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "Wrong!Pass123"));
            Assert.Equal(HttpStatusCode.Unauthorized, failResp.StatusCode);
        }

        // Even with correct password, locked account returns identical generic 401 (no 429 enumeration leak)
        var lockedResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        Assert.Equal(HttpStatusCode.Unauthorized, lockedResp.StatusCode);
        using var lockedDoc = JsonDocument.Parse(await lockedResp.Content.ReadAsStringAsync());
        Assert.Equal(expectedDetail, lockedDoc.RootElement.GetProperty("detail").GetString());

        // Confirm DB actually recorded the lockout
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.AsNoTracking().SingleAsync(u => u.Email == email);
            Assert.Equal(5, user.FailedLoginCount);
            Assert.NotNull(user.LockoutEndUtc);
        });

        // Clear lockout and deactivate account -> still identical generic 401
        await fixture.ExecuteDbAsync(async db =>
        {
            var user = await db.Users.SingleAsync(u => u.Email == email);
            user.FailedLoginCount = 0;
            user.LockoutEndUtc = null;
            user.IsActive = false;
            await db.SaveChangesAsync();
        });

        var inactiveResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        Assert.Equal(HttpStatusCode.Unauthorized, inactiveResp.StatusCode);
        using var inactiveDoc = JsonDocument.Parse(await inactiveResp.Content.ReadAsStringAsync());
        Assert.Equal(expectedDetail, inactiveDoc.RootElement.GetProperty("detail").GetString());
    }

    [Fact]
    public async Task Login_IssuesValidJwtWithExpectedClaimsAndRejectsExpiredOrTamperedJwt()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 7, 3, 12, 0, 0, TimeSpan.Zero));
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

        using var anonClient = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(anonClient, fakeEmail);

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword, "Expo iPhone"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var auth = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal("Bearer", auth.TokenType);
        Assert.False(string.IsNullOrWhiteSpace(auth.AccessToken));
        Assert.False(string.IsNullOrWhiteSpace(auth.RefreshToken));
        Assert.Equal(email, auth.User.Email);

        // Inspect JWT claims
        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(auth.AccessToken);
        Assert.Equal(auth.User.Id.ToString(), jwt.Subject);
        Assert.Equal(email, jwt.Claims.Single(c => c.Type == JwtRegisteredClaimNames.Email).Value);
        Assert.Equal(UserRole.Student.ToString(), jwt.Claims.Single(c => c.Type == "role").Value);
        Assert.Equal("IUShare.API.Tests", jwt.Issuer);
        Assert.Contains("IUShare.Mobile.Tests", jwt.Audiences);
        Assert.False(string.IsNullOrWhiteSpace(jwt.Id));
        Assert.Contains(jwt.Claims, c => c.Type == JwtRegisteredClaimNames.Iat);

        // Missing Authorization -> 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/auth/me")).StatusCode);

        // Valid JWT -> 200 OK
        using var authedClient = factory.CreateClient();
        authedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        var meResp = await authedClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = (await meResp.Content.ReadFromJsonAsync<UserProfileDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(auth.User.Id, me.Id);

        // Tampered signature JWT -> 401
        var forgedKey = new SymmetricSecurityKey(RandomNumberGenerator.GetBytes(48));
        var forgedNow = clock.GetUtcNow().UtcDateTime;
        var forgedToken = new JwtSecurityTokenHandler().CreateEncodedJwt(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity([new Claim(JwtRegisteredClaimNames.Sub, auth.User.Id.ToString()), new Claim("ver", "0")]),
            Issuer = "IUShare.API.Tests",
            Audience = "IUShare.Mobile.Tests",
            NotBefore = forgedNow,
            IssuedAt = forgedNow,
            Expires = forgedNow.AddMinutes(10),
            SigningCredentials = new SigningCredentials(forgedKey, SecurityAlgorithms.HmacSha256)
        });
        using var forgedClient = factory.CreateClient();
        forgedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", forgedToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await forgedClient.GetAsync("/api/auth/me")).StatusCode);

        // Expired JWT (advance past 15m + 30s clock skew) -> 401
        clock.Advance(TimeSpan.FromMinutes(17));
        Assert.Equal(HttpStatusCode.Unauthorized, (await authedClient.GetAsync("/api/auth/me")).StatusCode);
    }

    // =========================================================================
    // 4. Refresh Token Rotation, Reuse Detection & Concurrency
    // =========================================================================

    [Fact]
    public async Task Refresh_RotatesTokensDetectsReuseAndRevokesCompromisedFamily()
    {
        using var client = fixture.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fixture.EmailSender);

        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword, "Android Pixel"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var session1 = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        // Confirm refresh token is persisted ONLY as hash
        await fixture.ExecuteDbAsync(async db =>
        {
            var stored = await db.RefreshTokens.AsNoTracking().SingleAsync(rt => rt.UserId == session1.User.Id);
            Assert.NotEqual(session1.RefreshToken, stored.TokenHash);
        });

        // Rotate: session1 -> session2
        var refreshResp = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(session1.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);
        var session2 = (await refreshResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        Assert.NotEqual(session1.RefreshToken, session2.RefreshToken);

        // Verify token1 is revoked with ReplacedByTokenId pointing to token2 in the same family
        await fixture.ExecuteDbAsync(async db =>
        {
            var tokens = await db.RefreshTokens.AsNoTracking()
                .Where(rt => rt.UserId == session1.User.Id)
                .OrderBy(rt => rt.CreatedAtUtc)
                .ToListAsync();
            Assert.Equal(2, tokens.Count);
            Assert.Equal(tokens[0].FamilyId, tokens[1].FamilyId);
            Assert.NotNull(tokens[0].RevokedAtUtc);
            Assert.Equal("Rotated", tokens[0].RevokedReason);
            Assert.Equal(tokens[1].Id, tokens[0].ReplacedByTokenId);
            Assert.Null(tokens[1].RevokedAtUtc);
        });

        // Replay old rotated token1 -> Reuse detection triggers!
        var reuseResp = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(session1.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, reuseResp.StatusCode);

        // Entire family (including session2's refresh token AND access token via TokenVersion bump) must now be revoked
        var session2RefreshAfterReuse = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(session2.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, session2RefreshAfterReuse.StatusCode);

        using var session2Client = fixture.CreateAuthenticatedClient(session2.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await session2Client.GetAsync("/api/auth/me")).StatusCode);
    }

    [Fact]
    public async Task Refresh_ExpiredTokenRejected()
    {
        var clock = new MutableTimeProvider(new DateTimeOffset(2026, 7, 4, 12, 0, 0, TimeSpan.Zero));
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: false,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100",
                ["AuthSecurity:LoginRateLimitPermits"] = "100",
                ["AuthSecurity:OtpRateLimitPermits"] = "100",
                ["AuthSecurity:RefreshRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fakeEmail);
        var login = (await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        clock.Advance(TimeSpan.FromDays(15));

        var expiredRefresh = await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(login.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, expiredRefresh.StatusCode);
    }

    [Fact]
    public async Task Refresh_ConcurrentRequestsWithSameToken_AllowAtMostOneRotationAndNeverForkChains()
    {
        using var setupClient = fixture.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(setupClient, fixture.EmailSender);
        var login = (await (await setupClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        var tasks = Enumerable.Range(0, 6).Select(async _ =>
        {
            using var c = fixture.CreateClient();
            return await c.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(login.RefreshToken));
        }).ToArray();

        var responses = await Task.WhenAll(tasks);

        // Strictly 1 succeeded initially; all subsequent concurrent replays hit reuse detection (401); ZERO 500s
        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal(5, responses.Count(r => r.StatusCode == HttpStatusCode.Unauthorized));
        Assert.DoesNotContain(responses, r => (int)r.StatusCode >= 500);

        // Because replay was detected on the remaining 5 calls, zero active tokens remain in the family
        await fixture.ExecuteDbAsync(async db =>
        {
            var activeCount = await db.RefreshTokens.CountAsync(
                rt => rt.UserId == login.User.Id && rt.RevokedAtUtc == null);
            Assert.Equal(0, activeCount);
        });
    }

    // =========================================================================
    // 5. Logout & Logout-All
    // =========================================================================

    [Fact]
    public async Task Logout_RevokesOwnTokenIsIdempotentAndBlocksCrossUserRevocation()
    {
        using var anonClient = fixture.CreateClient();
        var (emailA, _) = await RegisterAndVerifyAsync(anonClient, fixture.EmailSender);
        var (emailB, _) = await RegisterAndVerifyAsync(anonClient, fixture.EmailSender);

        var sessionA = (await (await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(emailA, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;
        var sessionB = (await (await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(emailB, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        using var clientA = fixture.CreateAuthenticatedClient(sessionA.AccessToken);
        using var clientB = fixture.CreateAuthenticatedClient(sessionB.AccessToken);

        // User B cannot revoke User A's refresh token -> 403 Forbidden
        var crossLogoutResp = await clientB.PostAsJsonAsync("/api/auth/logout", new LogoutRequest(sessionA.RefreshToken));
        Assert.Equal(HttpStatusCode.Forbidden, crossLogoutResp.StatusCode);

        // User A's token is STILL valid and can refresh
        var stillValidResp = await anonClient.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(sessionA.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, stillValidResp.StatusCode);
        var rotatedA = (await stillValidResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        // User A logs out -> 204; repeated logout -> 204 (idempotent)
        Assert.Equal(HttpStatusCode.NoContent, (await clientA.PostAsJsonAsync("/api/auth/logout", new LogoutRequest(rotatedA.RefreshToken))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await clientA.PostAsJsonAsync("/api/auth/logout", new LogoutRequest(rotatedA.RefreshToken))).StatusCode);

        // Revoked token cannot refresh
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(rotatedA.RefreshToken))).StatusCode);

        // Logout-all revokes all sessions AND invalidates User B's active JWT immediately
        Assert.Equal(HttpStatusCode.NoContent, (await clientB.PostAsync("/api/auth/logout-all", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await clientB.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(sessionB.RefreshToken))).StatusCode);
    }

    // =========================================================================
    // 6. Password Reset
    // =========================================================================

    [Fact]
    public async Task PasswordReset_PreservesAntiEnumerationResetsPasswordAndRevokesSessions()
    {
        using var client = fixture.CreateClient();
        var (email, _) = await RegisterAndVerifyAsync(client, fixture.EmailSender);

        var session = (await (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword)))
            .Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        // Anti-enumeration: existing vs non-existing account return identical 200 OK payload
        var existingResp = await client.PostAsJsonAsync("/api/auth/forgot-password", new ForgotPasswordRequest(email));
        var unknownResp = await client.PostAsJsonAsync("/api/auth/forgot-password", new ForgotPasswordRequest("doesnotexist@ogr.iu.edu.tr"));
        Assert.Equal(HttpStatusCode.OK, existingResp.StatusCode);
        Assert.Equal(HttpStatusCode.OK, unknownResp.StatusCode);
        Assert.Equal(await existingResp.Content.ReadAsStringAsync(), await unknownResp.Content.ReadAsStringAsync());

        var resetCode = fixture.EmailSender.ExtractLatestSixDigitCode(email);

        // Weak new password rejected
        var weakResetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(email, resetCode, "weak"));
        Assert.Equal(HttpStatusCode.BadRequest, weakResetResp.StatusCode);

        // Invalid code rejected
        var wrongCode = resetCode == "000000" ? "111111" : "000000";
        var wrongCodeResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(email, wrongCode, NewStrongPassword));
        Assert.Equal(HttpStatusCode.BadRequest, wrongCodeResp.StatusCode);

        // Valid reset succeeds
        var resetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(email, resetCode, NewStrongPassword));
        Assert.Equal(HttpStatusCode.OK, resetResp.StatusCode);

        // Replaying consumed reset token fails
        var replayResetResp = await client.PostAsJsonAsync("/api/auth/reset-password", new ResetPasswordRequest(email, resetCode, "Another!Pass2028"));
        Assert.Equal(HttpStatusCode.BadRequest, replayResetResp.StatusCode);

        // Existing access token AND refresh token are immediately invalidated
        using var oldJwtClient = fixture.CreateAuthenticatedClient(session.AccessToken);
        Assert.Equal(HttpStatusCode.Unauthorized, (await oldJwtClient.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(session.RefreshToken))).StatusCode);

        // Old password fails; new password succeeds
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, NewStrongPassword))).StatusCode);
    }

    // =========================================================================
    // 7. Authorization, Role Policies, IDOR Protection & Startup Pepper Check
    // =========================================================================

    [Fact]
    public async Task Authorization_EnforcesJwtRolePoliciesAndCrossUserOwnership()
    {
        using var anonClient = fixture.CreateClient();
        var (ownerEmail, _) = await RegisterAndVerifyAsync(anonClient, fixture.EmailSender);
        var (borrowerEmail, _) = await RegisterAndVerifyAsync(anonClient, fixture.EmailSender);
        var (adminEmail, _) = await RegisterAndVerifyAsync(anonClient, fixture.EmailSender);

        // Promote third user to Admin in DB
        await fixture.ExecuteDbAsync(async db =>
        {
            var adminUser = await db.Users.SingleAsync(u => u.Email == adminEmail);
            adminUser.Role = UserRole.Admin;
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

        // Unauthenticated protected requests rejected with 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/favorites")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/conversations")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/notifications")).StatusCode);

        // Owner creates a Rent listing via JWT
        var createListingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "JWT Protected Calculator", "TI-84 Plus", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 100m, "TRY", false, RentalPeriod.Weekly, "1 week", 7, "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, createListingResp.StatusCode);
        var listing = (await createListingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Cross-user IDOR attempt: Borrower cannot delete Owner's listing -> 403
        Assert.Equal(HttpStatusCode.Forbidden, (await borrowerClient.DeleteAsync($"/api/listings/{listing.Id}")).StatusCode);

        // Verify ASP.NET Core AdminOnly policy enforces role claims
        using (var scope = fixture.Factory.Services.CreateScope())
        {
            var authzService = scope.ServiceProvider.GetRequiredService<IAuthorizationService>();
            var studentPrincipal = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim("sub", borrowerSession.User.Id.ToString()), new Claim("role", UserRole.Student.ToString())],
                "Bearer", "sub", "role"));
            var adminPrincipal = new ClaimsPrincipal(new ClaimsIdentity(
                [new Claim("sub", adminSession.User.Id.ToString()), new Claim("role", UserRole.Admin.ToString())],
                "Bearer", "sub", "role"));

            Assert.False((await authzService.AuthorizeAsync(studentPrincipal, AuthorizationPolicies.AdminOnly)).Succeeded);
            Assert.True((await authzService.AuthorizeAsync(adminPrincipal, AuthorizationPolicies.AdminOnly)).Succeeded);
        }

        // End-to-end role-based dispute resolution: create -> approve -> handover -> dispute -> outsider Student 403 -> Admin 200
        var reqResp = await borrowerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            ListingId: listing.Id,
            RequestedStartDateUtc: null,
            RequestedEndDateUtc: null,
            RequestedDurationDays: 7,
            RequestedDurationText: "1 week",
            Message: "Need for exam"));
        Assert.Equal(HttpStatusCode.Created, reqResp.StatusCode);
        var borrowReq = (await reqResp.Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        var approveResp = await ownerClient.PostAsJsonAsync($"/api/borrow-requests/{borrowReq.Id}/approve", new ApproveBorrowRequestRequest(
            ResponseNote: "Approved",
            AgreedPrice: 100m,
            HandoverLocation: "Beyazıt Campus",
            DueDateUtc: DateTime.UtcNow.AddDays(7),
            Notes: null));
        Assert.Equal(HttpStatusCode.OK, approveResp.StatusCode);
        var approved = (await approveResp.Content.ReadFromJsonAsync<BorrowApprovalResultDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/handover",
            new RecordHandoverRequest("Beyazıt Campus", DateTime.UtcNow.AddDays(7), null))).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await borrowerClient.PatchAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/status",
            new UpdateBorrowTransactionStatusRequest(BorrowTransactionStatus.Disputed, "Item damaged"))).StatusCode);

        // Borrower (Student) cannot resolve dispute -> 403
        Assert.Equal(HttpStatusCode.Forbidden, (await borrowerClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Trying to self-resolve"))).StatusCode);

        // Admin JWT resolves dispute -> 200
        Assert.Equal(HttpStatusCode.OK, (await adminClient.PostAsJsonAsync(
            $"/api/borrow-transactions/{approved.Transaction.Id}/resolve-dispute",
            new ResolveBorrowDisputeRequest(BorrowTransactionStatus.Returned, "Admin mediated resolution"))).StatusCode);
    }

    [Fact]
    public async Task StartupValidation_FailsWhenOtpPepperIsMissingOrEqualsJwtSigningKey()
    {
        await using var missingPepperFactory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:OtpPepper"] = ""
            });
        var missingEx = Assert.Throws<Microsoft.Extensions.Options.OptionsValidationException>(() => missingPepperFactory.CreateClient());
        Assert.Contains(missingEx.Failures, f => f.Contains("AuthSecurity:OtpPepper", StringComparison.Ordinal));

        const string sharedSecret = "7kM9pR2vT5xW8zB1dF4hJ6lN0qS3uY5aC8eG2iK4";
        await using var sameAsJwtFactory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Jwt:SigningKey"] = sharedSecret,
                ["AuthSecurity:OtpPepper"] = sharedSecret
            });
        var sameEx = Assert.Throws<Microsoft.Extensions.Options.OptionsValidationException>(() => sameAsJwtFactory.CreateClient());
        Assert.Contains(sameEx.Failures, f => f.Contains("independent of Jwt:SigningKey", StringComparison.Ordinal));
    }

    // =========================================================================
    // 8. Auth Endpoint Rate Limiting (Production Defaults)
    // =========================================================================

    [Fact]
    public async Task AuthRateLimiter_EnforcesLoginAndRegisterLimitsInProduction()
    {
        await using var prodFactory = fixture.CreateFactoryForEnvironment("Production");
        using var prodClient = prodFactory.CreateClient();

        // Register rate limit default is 10 per 15 min -> #11 returns 429 ProblemDetails
        for (var i = 1; i <= 10; i++)
        {
            var resp = await prodClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
                "Rate Limit", "invalid-email", "weak"));
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        var throttledRegister = await prodClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            "Rate Limit", "invalid-email", "weak"));
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledRegister.StatusCode);
        Assert.Equal("application/problem+json", throttledRegister.Content.Headers.ContentType?.MediaType);

        // Login rate limit default is 15 per 5 min -> #16 returns 429 ProblemDetails
        for (var i = 1; i <= 15; i++)
        {
            var resp = await prodClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(
                "invalid-email", "x"));
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        var throttledLogin = await prodClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(
            "invalid-email", "x"));
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledLogin.StatusCode);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Register_WithoutTermsAcceptance_ReturnsBadRequestAndDoesNotCreateUser(string? acceptedTermsVersion)
    {
        using var client = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"noterms.{tag}@ogr.iu.edu.tr";

        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "No Terms Student",
            Email: email,
            Password: StrongPassword,
            AcceptedTermsVersion: acceptedTermsVersion,
            BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.False(await db.Users.AnyAsync(u => u.Email == email));
        });
    }

    [Theory]
    [InlineData("0.9")]
    [InlineData("2.0")]
    [InlineData("arbitrary")]
    public async Task Register_WithInvalidTermsVersion_ReturnsBadRequestAndDoesNotCreateUser(string invalidVersion)
    {
        using var client = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"badterms.{tag}@ogr.iu.edu.tr";

        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Invalid Terms Student",
            Email: email,
            Password: StrongPassword,
            AcceptedTermsVersion: invalidVersion,
            BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.False(await db.Users.AnyAsync(u => u.Email == email));
        });
    }

    [Fact]
    public async Task Register_WithValidTermsAcceptance_PersistsVersionAndServerUtcTimestamp()
    {
        var fixedNow = new DateTimeOffset(2026, 12, 11, 9, 30, 0, TimeSpan.Zero);
        var clock = new MutableTimeProvider(fixedNow);
        var fakeEmail = new FakeEmailSender();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["AuthSecurity:RegisterRateLimitPermits"] = "100"
            },
            fakeEmailSender: fakeEmail,
            timeProvider: clock);

        using var client = factory.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"termsok.{tag}@ogr.iu.edu.tr";

        var response = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Terms Accepted Student",
            Email: email,
            Password: StrongPassword,
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var dto = (await response.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions))!;

        await fixture.ExecuteDbAsync(async db =>
        {
            var acceptance = await db.UserTermsAcceptances
                .AsNoTracking()
                .SingleOrDefaultAsync(a => a.UserId == dto.UserId);

            Assert.NotNull(acceptance);
            Assert.Equal("1.0", acceptance!.TermsVersion);
            Assert.Equal(DateTimeKind.Utc, acceptance.AcceptedAtUtc.Kind);
            Assert.Equal(fixedNow.UtcDateTime, acceptance.AcceptedAtUtc);
        });
    }

    // =========================================================================
    // Helpers
    // =========================================================================

    private async Task<(string Email, string OtpCode)> RegisterStudentAsync(
        HttpClient client,
        FakeEmailSender? emailSender = null)
    {
        var sender = emailSender ?? fixture.EmailSender;
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"student.{tag}@ogr.iu.edu.tr";

        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: $"Student {tag}",
            Email: email,
            Password: StrongPassword,
            Faculty: "İktisat Fakültesi",
            Department: "Yönetim Bilişim Sistemleri",
            Grade: "3. Sınıf",
            AcceptedTermsVersion: "1.0", BirthDate: "2000-01-15"));

        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var otp = sender.ExtractLatestSixDigitCode(email);
        return (email, otp);
    }

    private async Task<(string Email, string OtpCode)> RegisterAndVerifyAsync(
        HttpClient client,
        FakeEmailSender? emailSender = null)
    {
        var (email, otp) = await RegisterStudentAsync(client, emailSender);
        var verifyResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);
        return (email, otp);
    }

    private sealed class MutableTimeProvider(DateTimeOffset initialUtc) : TimeProvider
    {
        private DateTimeOffset _currentUtc = initialUtc;

        public override DateTimeOffset GetUtcNow() => _currentUtc;

        public void Advance(TimeSpan delta) => _currentUtc = _currentUtc.Add(delta);
    }
}
