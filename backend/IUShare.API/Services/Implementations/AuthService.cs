using IUShare.API.Data;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Users;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class AuthService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IPasswordHasher<User> passwordHasher,
    ITokenService tokenService,
    IUniversityEmailValidator emailValidator,
    IEmailSender emailSender,
    IEmailTemplateRenderer emailTemplateRenderer,
    IOptions<AuthSecurityOptions> securityOptions,
    TimeProvider timeProvider,
    IHttpContextAccessor httpContextAccessor,
    ILogger<AuthService> logger) : IAuthService
{
    private const string GenericResendMessage =
        "If an eligible unverified account exists for this email, a new verification code has been sent.";

    private const string GenericForgotPasswordMessage =
        "If an account with that email exists, a password reset code has been sent.";

    private const string GenericInvalidCredentialsMessage =
        "Invalid email or password.";

    private const string GenericInvalidVerificationCodeMessage =
        "Invalid or expired verification code.";

    private const string GenericInvalidResetCodeMessage =
        "Invalid or expired password reset code.";

    private const string GenericEmailDeliveryUnavailableMessage =
        "Unable to deliver the email right now. Please try again shortly.";

    // Cached per-process dummy hash matching the exact configured PBKDF2-HMAC-SHA512 iteration count
    // so login attempts against unknown/locked accounts perform constant work (timing-enumeration defense).
    private static readonly object DummyHashLock = new();
    private static string? _cachedDummyPasswordHash;

    public async Task<RegisterResponseDto> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var (normalizedEmail, birthDate) = AuthValidator.ValidateRegisterRequest(
            request,
            emailValidator,
            options,
            DateOnly.FromDateTime(now));

        var emailExists = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Email == normalizedEmail, cancellationToken);

        if (emailExists)
        {
            throw new ConflictException("An account with this email address already exists.");
        }

        var user = new User
        {
            Id = Guid.CreateVersion7(),
            Email = normalizedEmail,
            FullName = request.FullName.Trim(),
            BirthDate = birthDate,
            University = "İstanbul Üniversitesi",
            Faculty = NormalizeOptional(request.Faculty),
            Department = NormalizeOptional(request.Department),
            Grade = NormalizeOptional(request.Grade),
            Role = UserRole.Student,
            IsEmailVerified = false,
            EmailVerifiedAtUtc = null,
            IsVerifiedStudent = false,
            IsActive = true,
            PasswordChangedAtUtc = now,
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        // Compute PBKDF2 hash before opening any database transaction.
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        var otpCode = tokenService.GenerateOtpCode(options.EmailVerificationCodeLength);
        var verificationTokenId = Guid.CreateVersion7();
        var expiresAtUtc = now.AddMinutes(options.EmailVerificationTokenExpirationMinutes);

        var verificationToken = new EmailVerificationToken
        {
            Id = verificationTokenId,
            UserId = user.Id,
            Email = normalizedEmail,
            TokenHash = tokenService.HashOtp(
                TokenService.EmailVerificationOtpPurpose,
                verificationTokenId,
                user.Id,
                otpCode),
            CreatedAtUtc = now,
            ExpiresAtUtc = expiresAtUtc,
            AttemptCount = 0
        };

        var termsAcceptance = new UserTermsAcceptance
        {
            Id = Guid.CreateVersion7(),
            UserId = user.Id,
            TermsVersion = options.ActiveTermsVersion.Trim(),
            AcceptedAtUtc = now
        };

        await using (var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            dbContext.Users.Add(user);
            dbContext.EmailVerificationTokens.Add(verificationToken);
            dbContext.UserTermsAcceptances.Add(termsAcceptance);

            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (IsPostgresUniqueViolation(ex))
            {
                await transaction.RollbackAsync(cancellationToken);
                throw new ConflictException("An account with this email address already exists.");
            }
        }

        // Dispatch email strictly AFTER committing the DB transaction.
        var rendered = emailTemplateRenderer.RenderEmailVerification(
            user.FullName,
            otpCode,
            options.EmailVerificationTokenExpirationMinutes);

        await SendEmailOrCompensateTokenAsync(
            new EmailMessage(user.Email, user.FullName, rendered.Subject, rendered.HtmlBody, rendered.PlainTextBody),
            () => CompensateUndeliveredVerificationTokenAsync(verificationTokenId, cancellationToken),
            "email verification",
            user.Id,
            cancellationToken);

        logger.LogInformation(
            "Registered new unverified account {UserId}. Verification code dispatched.",
            user.Id);

        return new RegisterResponseDto(
            UserId: user.Id,
            Email: user.Email,
            FullName: user.FullName,
            IsEmailVerified: false,
            VerificationCodeExpiresAtUtc: expiresAtUtc,
            Message: "Registration successful. Please verify your university email address using the code sent to your inbox.");
    }

    public async Task<AuthMessageResponseDto> VerifyEmailAsync(
        VerifyEmailRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var (normalizedEmail, code) = AuthValidator.ValidateVerifyEmailRequest(request, emailValidator, options);

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var lockedUserId = await LockUserByEmailForUpdateAsync(normalizedEmail, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (lockedUserId is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidVerificationCodeMessage);
        }

        var user = await dbContext.Users
            .SingleOrDefaultAsync(u => u.Id == lockedUserId.Value, cancellationToken);

        if (user is null || !user.IsActive || user.IsEmailVerified)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidVerificationCodeMessage);
        }

        var activeToken = await dbContext.EmailVerificationTokens
            .SingleOrDefaultAsync(
                t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null,
                cancellationToken);

        if (activeToken is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidVerificationCodeMessage);
        }

        if (activeToken.ExpiresAtUtc <= now)
        {
            activeToken.RevokedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new ValidationException(GenericInvalidVerificationCodeMessage);
        }

        var isValid = tokenService.VerifyOtpHash(
            TokenService.EmailVerificationOtpPurpose,
            activeToken.Id,
            user.Id,
            code,
            activeToken.TokenHash);

        if (!isValid)
        {
            activeToken.AttemptCount++;
            if (activeToken.AttemptCount >= options.MaxEmailVerificationAttempts)
            {
                activeToken.RevokedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
                logger.LogWarning(
                    "Email verification token {TokenId} for user {UserId} revoked after reaching max attempts ({MaxAttempts}).",
                    activeToken.Id,
                    user.Id,
                    options.MaxEmailVerificationAttempts);
            }

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new ValidationException(GenericInvalidVerificationCodeMessage);
        }

        // Email OTP verification proves email inbox ownership ONLY — never automatically sets IsVerifiedStudent.
        activeToken.ConsumedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
        user.IsEmailVerified = true;
        user.EmailVerifiedAtUtc = now;

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        logger.LogInformation("Verified university email ownership for user {UserId}.", user.Id);

        return new AuthMessageResponseDto("Email verified successfully. You can now sign in.");
    }

    public async Task<AuthMessageResponseDto> ResendVerificationAsync(
        ResendVerificationRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var normalizedEmail = AuthValidator.ValidateEmailOnlyRequest(request.Email, emailValidator);

        User? targetUser = null;
        Guid? newTokenId = null;
        string? newOtpCode = null;

        await using (var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            var lockedUserId = await LockUserByEmailForUpdateAsync(normalizedEmail, cancellationToken);
            var now = timeProvider.GetUtcNow().UtcDateTime;
            if (lockedUserId is null)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericResendMessage);
            }

            var user = await dbContext.Users
                .SingleOrDefaultAsync(u => u.Id == lockedUserId.Value, cancellationToken);

            if (user is null || !user.IsActive || user.IsEmailVerified)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericResendMessage);
            }

            var latestToken = await dbContext.EmailVerificationTokens
                .AsNoTracking()
                .Where(t => t.UserId == user.Id)
                .OrderByDescending(t => t.CreatedAtUtc)
                .ThenByDescending(t => t.Id)
                .FirstOrDefaultAsync(cancellationToken);

            // Exempt delivery-failed compensated tokens from cooldown so users can immediately retry after transient SMTP failure.
            // During normal cooldown, suppress sending and return the identical generic 200 OK response (anti-enumeration).
            if (latestToken is not null &&
                !IsDeliveryCompensatedToken(latestToken.RevokedAtUtc, latestToken.ConsumedAtUtc, latestToken.AttemptCount, latestToken.ExpiresAtUtc, now) &&
                (now - latestToken.CreatedAtUtc).TotalSeconds < options.EmailVerificationResendCooldownSeconds)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericResendMessage);
            }

            var pendingTokens = await dbContext.EmailVerificationTokens
                .Where(t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var pending in pendingTokens)
            {
                pending.RevokedAtUtc = ClampAtOrAfter(now, pending.CreatedAtUtc);
            }

            var otpCode = tokenService.GenerateOtpCode(options.EmailVerificationCodeLength);
            var tokenId = Guid.CreateVersion7();

            var replacement = new EmailVerificationToken
            {
                Id = tokenId,
                UserId = user.Id,
                Email = user.Email,
                TokenHash = tokenService.HashOtp(
                    TokenService.EmailVerificationOtpPurpose,
                    tokenId,
                    user.Id,
                    otpCode),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(options.EmailVerificationTokenExpirationMinutes),
                AttemptCount = 0
            };

            dbContext.EmailVerificationTokens.Add(replacement);

            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (IsPostgresUniqueViolation(ex))
            {
                await transaction.RollbackAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericResendMessage);
            }

            targetUser = user;
            newTokenId = tokenId;
            newOtpCode = otpCode;
        }

        var rendered = emailTemplateRenderer.RenderEmailVerification(
            targetUser.FullName,
            newOtpCode,
            options.EmailVerificationTokenExpirationMinutes);

        await SendEmailOrCompensateTokenAsync(
            new EmailMessage(targetUser.Email, targetUser.FullName, rendered.Subject, rendered.HtmlBody, rendered.PlainTextBody),
            () => CompensateUndeliveredVerificationTokenAsync(newTokenId.Value, cancellationToken),
            "email verification resend",
            targetUser.Id,
            cancellationToken);

        return new AuthMessageResponseDto(GenericResendMessage);
    }

    public async Task<AuthTokenResponseDto> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var normalizedEmail = AuthValidator.ValidateLoginRequest(request, emailValidator, options);

        // Phase 1 (unlocked): read minimal snapshot and perform expensive PBKDF2 verification OUTSIDE any DB transaction/lock.
        var snapshot = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Email == normalizedEmail)
            .Select(u => new { u.Id, u.PasswordHash, u.LockoutEndUtc })
            .FirstOrDefaultAsync(cancellationToken);

        var preCheckNow = timeProvider.GetUtcNow().UtcDateTime;

        if (snapshot is null || string.IsNullOrEmpty(snapshot.PasswordHash))
        {
            PerformDummyPasswordVerification(request.Password);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        // Preserve anti-enumeration: locked accounts receive the exact same 401 generic failure as invalid credentials,
        // and perform dummy work to equalize response timing without holding any DB lock.
        if (snapshot.LockoutEndUtc.HasValue && snapshot.LockoutEndUtc.Value > preCheckNow)
        {
            PerformDummyPasswordVerification(request.Password);
            logger.LogWarning("Rejected login attempt for locked account {UserId}.", snapshot.Id);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        var snapshotUser = new User { Id = snapshot.Id, Email = normalizedEmail };
        var verificationResult = passwordHasher.VerifyHashedPassword(snapshotUser, snapshot.PasswordHash, request.Password);

        string? rehashedPassword = null;
        if (verificationResult == PasswordVerificationResult.SuccessRehashNeeded)
        {
            rehashedPassword = passwordHasher.HashPassword(snapshotUser, request.Password);
        }

        // Phase 2 (short locked critical section): acquire FOR UPDATE lock, re-validate authoritative state, and commit atomically.
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var lockedUserId = await LockUserByIdForUpdateAsync(snapshot.Id, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (lockedUserId is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        var user = await dbContext.Users
            .SingleOrDefaultAsync(u => u.Id == lockedUserId.Value, cancellationToken);

        // If account vanished or PasswordHash changed concurrently (e.g., concurrent password reset),
        // discard stale verification result without mutating FailedLoginCount.
        if (user is null ||
            string.IsNullOrEmpty(user.PasswordHash) ||
            !string.Equals(user.PasswordHash, snapshot.PasswordHash, StringComparison.Ordinal))
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        // Re-check lockout under the authoritative row lock (protects against concurrent brute-force attempts).
        if (user.LockoutEndUtc.HasValue && user.LockoutEndUtc.Value > now)
        {
            await transaction.RollbackAsync(cancellationToken);
            logger.LogWarning("Rejected login attempt for locked account {UserId}.", user.Id);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        // Reset stale failed-login counter once a prior lockout window has expired.
        if (user.LockoutEndUtc.HasValue && user.LockoutEndUtc.Value <= now)
        {
            user.FailedLoginCount = 0;
            user.LockoutEndUtc = null;
        }

        if (verificationResult == PasswordVerificationResult.Failed)
        {
            user.FailedLoginCount++;
            if (user.FailedLoginCount >= options.MaxFailedLoginAttempts)
            {
                user.LockoutEndUtc = now.AddMinutes(options.LockoutDurationMinutes);
                logger.LogWarning(
                    "Account {UserId} locked until {LockoutEndUtc} after {FailedCount} failed attempts.",
                    user.Id,
                    user.LockoutEndUtc,
                    user.FailedLoginCount);
            }

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        // Preserve strict anti-enumeration: do not distinguish inactive or unverified accounts from invalid credentials.
        if (!user.IsActive)
        {
            await transaction.RollbackAsync(cancellationToken);
            logger.LogWarning("Rejected login attempt for inactive account {UserId}.", user.Id);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        if (options.RequireVerifiedEmailForLogin && !user.IsEmailVerified)
        {
            await transaction.RollbackAsync(cancellationToken);
            logger.LogWarning("Rejected login attempt for unverified account {UserId}.", user.Id);
            throw new UnauthorizedException(GenericInvalidCredentialsMessage);
        }

        if (rehashedPassword is not null)
        {
            user.PasswordHash = rehashedPassword;
        }

        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.LastLoginAtUtc = now;

        await EnforceActiveRefreshTokenCapAsync(user.Id, options.MaxActiveRefreshTokensPerUser, now, cancellationToken);

        var generatedRefresh = tokenService.GenerateRefreshToken();
        var refreshEntity = new RefreshToken
        {
            Id = Guid.CreateVersion7(),
            UserId = user.Id,
            TokenHash = generatedRefresh.TokenHash,
            FamilyId = Guid.CreateVersion7(),
            CreatedAtUtc = now,
            ExpiresAtUtc = generatedRefresh.ExpiresAtUtc,
            DeviceName = NormalizeOptional(request.DeviceName),
            CreatedByIp = ResolveClientIpAddress()
        };

        dbContext.RefreshTokens.Add(refreshEntity);

        var generatedAccess = tokenService.GenerateAccessToken(user);

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        logger.LogInformation("User {UserId} signed in successfully.", user.Id);

        return new AuthTokenResponseDto(
            AccessToken: generatedAccess.Token,
            AccessTokenExpiresAtUtc: generatedAccess.ExpiresAtUtc,
            RefreshToken: generatedRefresh.RawToken,
            RefreshTokenExpiresAtUtc: generatedRefresh.ExpiresAtUtc,
            TokenType: "Bearer",
            User: MapToProfileDto(user));
    }

    public async Task<AuthTokenResponseDto> RefreshAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default)
    {
        var rawRefreshToken = AuthValidator.ValidateRefreshTokenRequest(request);
        var options = securityOptions.Value;
        var tokenHash = tokenService.HashRefreshToken(rawRefreshToken);

        var tokenLookup = await dbContext.RefreshTokens
            .AsNoTracking()
            .Where(rt => rt.TokenHash == tokenHash)
            .Select(rt => new { rt.Id, rt.UserId })
            .FirstOrDefaultAsync(cancellationToken);

        if (tokenLookup is null)
        {
            throw new UnauthorizedException("Invalid refresh token.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Serialize all refresh operations for this user so concurrent refreshes cannot fork token chains.
        var lockedUserId = await LockUserByIdForUpdateAsync(tokenLookup.UserId, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (lockedUserId is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException("Invalid refresh token.");
        }

        var existingToken = await dbContext.RefreshTokens
            .Include(rt => rt.User)
            .SingleOrDefaultAsync(rt => rt.Id == tokenLookup.Id, cancellationToken);

        if (existingToken is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException("Invalid refresh token.");
        }

        // Reuse detection: presenting an already-revoked refresh token compromises the entire session family.
        if (existingToken.RevokedAtUtc.HasValue)
        {
            var activeFamilyTokens = await dbContext.RefreshTokens
                .Where(rt => rt.FamilyId == existingToken.FamilyId && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var familyToken in activeFamilyTokens)
            {
                familyToken.RevokedAtUtc = ClampAtOrAfter(now, familyToken.CreatedAtUtc);
                familyToken.RevokedReason = "ReuseDetected";
            }

            existingToken.User.TokenVersion++;

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            logger.LogWarning(
                "Refresh token reuse detected for user {UserId}, family {FamilyId}, token {TokenId}. Revoked {RevokedCount} active family tokens.",
                existingToken.UserId,
                existingToken.FamilyId,
                existingToken.Id,
                activeFamilyTokens.Count);

            throw new UnauthorizedException("Refresh token reuse detected. Please sign in again.");
        }

        if (existingToken.ExpiresAtUtc <= now)
        {
            existingToken.RevokedAtUtc = ClampAtOrAfter(now, existingToken.CreatedAtUtc);
            existingToken.RevokedReason = "Expired";
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new UnauthorizedException("Refresh token has expired.");
        }

        if (!existingToken.User.IsActive ||
            (options.RequireVerifiedEmailForLogin && !existingToken.User.IsEmailVerified))
        {
            var activeFamilyTokens = await dbContext.RefreshTokens
                .Where(rt => rt.FamilyId == existingToken.FamilyId && rt.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var familyToken in activeFamilyTokens)
            {
                familyToken.RevokedAtUtc = ClampAtOrAfter(now, familyToken.CreatedAtUtc);
                familyToken.RevokedReason = "AccountRestricted";
            }

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new ForbiddenException("This account is not permitted to refresh sessions.");
        }

        var generatedRefresh = tokenService.GenerateRefreshToken();
        var replacementCreatedAt = ClampAtOrAfter(now, existingToken.CreatedAtUtc);
        var replacementExpiresAt = generatedRefresh.ExpiresAtUtc > replacementCreatedAt
            ? generatedRefresh.ExpiresAtUtc
            : replacementCreatedAt.AddMinutes(1);

        var replacementToken = new RefreshToken
        {
            Id = Guid.CreateVersion7(),
            UserId = existingToken.UserId,
            TokenHash = generatedRefresh.TokenHash,
            FamilyId = existingToken.FamilyId,
            CreatedAtUtc = replacementCreatedAt,
            ExpiresAtUtc = replacementExpiresAt,
            DeviceName = NormalizeOptional(request.DeviceName) ?? existingToken.DeviceName,
            CreatedByIp = ResolveClientIpAddress()
        };

        dbContext.RefreshTokens.Add(replacementToken);

        existingToken.RevokedAtUtc = ClampAtOrAfter(now, existingToken.CreatedAtUtc);
        existingToken.RevokedReason = "Rotated";
        existingToken.ReplacedByToken = replacementToken;

        var generatedAccess = tokenService.GenerateAccessToken(existingToken.User);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (IsPostgresUniqueViolation(ex))
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException("Refresh token could not be rotated. Please sign in again.");
        }

        return new AuthTokenResponseDto(
            AccessToken: generatedAccess.Token,
            AccessTokenExpiresAtUtc: generatedAccess.ExpiresAtUtc,
            RefreshToken: generatedRefresh.RawToken,
            RefreshTokenExpiresAtUtc: replacementExpiresAt,
            TokenType: "Bearer",
            User: MapToProfileDto(existingToken.User));
    }

    public async Task LogoutAsync(
        LogoutRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var rawRefreshToken = AuthValidator.ValidateLogoutRequest(request);
        var tokenHash = tokenService.HashRefreshToken(rawRefreshToken);

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockUserByIdForUpdateAsync(currentUserId, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;

        var token = await dbContext.RefreshTokens
            .SingleOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);

        if (token is null)
        {
            // Safe idempotent logout when token is unknown.
            await transaction.CommitAsync(cancellationToken);
            return;
        }

        if (token.UserId != currentUserId)
        {
            await transaction.RollbackAsync(cancellationToken);
            logger.LogWarning(
                "User {ActingUserId} attempted to revoke refresh token {TokenId} owned by another user.",
                currentUserId,
                token.Id);
            throw new ForbiddenException("You cannot revoke a refresh token belonging to another user.");
        }

        if (!token.RevokedAtUtc.HasValue)
        {
            token.RevokedAtUtc = ClampAtOrAfter(now, token.CreatedAtUtc);
            token.RevokedReason = "Logout";
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
    }

    public async Task LogoutAllAsync(CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var lockedUserId = await LockUserByIdForUpdateAsync(currentUserId, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (lockedUserId is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new UnauthorizedException("User account was not found.");
        }

        var user = await dbContext.Users.SingleAsync(u => u.Id == lockedUserId.Value, cancellationToken);
        var activeTokens = await dbContext.RefreshTokens
            .Where(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var token in activeTokens)
        {
            token.RevokedAtUtc = ClampAtOrAfter(now, token.CreatedAtUtc);
            token.RevokedReason = "LogoutAll";
        }

        user.TokenVersion++;

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        logger.LogInformation(
            "User {UserId} signed out of all sessions ({RevokedCount} refresh tokens revoked).",
            user.Id,
            activeTokens.Count);
    }

    public async Task<AuthMessageResponseDto> ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var normalizedEmail = AuthValidator.ValidateEmailOnlyRequest(request.Email, emailValidator);

        User? targetUser = null;
        Guid? newTokenId = null;
        string? newResetCode = null;

        await using (var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            var lockedUserId = await LockUserByEmailForUpdateAsync(normalizedEmail, cancellationToken);
            var now = timeProvider.GetUtcNow().UtcDateTime;
            if (lockedUserId is null)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericForgotPasswordMessage);
            }

            var user = await dbContext.Users
                .SingleOrDefaultAsync(u => u.Id == lockedUserId.Value, cancellationToken);

            if (user is null || !user.IsActive || !user.IsEmailVerified)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericForgotPasswordMessage);
            }

            var latestToken = await dbContext.PasswordResetTokens
                .AsNoTracking()
                .Where(t => t.UserId == user.Id)
                .OrderByDescending(t => t.CreatedAtUtc)
                .ThenByDescending(t => t.Id)
                .FirstOrDefaultAsync(cancellationToken);

            // Preserve strict anti-enumeration equivalence on forgot-password: suppress duplicate dispatch during cooldown,
            // while exempting delivery-failed compensated tokens so retries are not blocked after transient SMTP failure.
            if (latestToken is not null &&
                !IsDeliveryCompensatedToken(latestToken.RevokedAtUtc, latestToken.ConsumedAtUtc, latestToken.AttemptCount, latestToken.ExpiresAtUtc, now) &&
                (now - latestToken.CreatedAtUtc).TotalSeconds < options.PasswordResetResendCooldownSeconds)
            {
                await transaction.CommitAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericForgotPasswordMessage);
            }

            var pendingTokens = await dbContext.PasswordResetTokens
                .Where(t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null)
                .ToListAsync(cancellationToken);

            foreach (var pending in pendingTokens)
            {
                pending.RevokedAtUtc = ClampAtOrAfter(now, pending.CreatedAtUtc);
            }

            var resetCode = tokenService.GenerateOtpCode(options.EmailVerificationCodeLength);
            var tokenId = Guid.CreateVersion7();

            var resetToken = new PasswordResetToken
            {
                Id = tokenId,
                UserId = user.Id,
                TokenHash = tokenService.HashOtp(
                    TokenService.PasswordResetOtpPurpose,
                    tokenId,
                    user.Id,
                    resetCode),
                CreatedAtUtc = now,
                ExpiresAtUtc = now.AddMinutes(options.PasswordResetTokenExpirationMinutes),
                AttemptCount = 0,
                RequestedByIp = ResolveClientIpAddress()
            };

            dbContext.PasswordResetTokens.Add(resetToken);

            try
            {
                await dbContext.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (IsPostgresUniqueViolation(ex))
            {
                await transaction.RollbackAsync(cancellationToken);
                return new AuthMessageResponseDto(GenericForgotPasswordMessage);
            }

            targetUser = user;
            newTokenId = tokenId;
            newResetCode = resetCode;
        }

        var rendered = emailTemplateRenderer.RenderPasswordReset(
            targetUser.FullName,
            newResetCode,
            options.PasswordResetTokenExpirationMinutes);

        await SendEmailOrCompensateTokenAsync(
            new EmailMessage(targetUser.Email, targetUser.FullName, rendered.Subject, rendered.HtmlBody, rendered.PlainTextBody),
            () => CompensateUndeliveredPasswordResetTokenAsync(newTokenId.Value, cancellationToken),
            "password reset",
            targetUser.Id,
            cancellationToken);

        return new AuthMessageResponseDto(GenericForgotPasswordMessage);
    }

    public async Task<AuthMessageResponseDto> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken = default)
    {
        var options = securityOptions.Value;
        var (normalizedEmail, code) = AuthValidator.ValidateResetPasswordRequest(request, emailValidator, options);

        // Phase 1 (unlocked): pre-check active token validity so expensive PBKDF2 hashing for the new password
        // is performed OUTSIDE any database transaction or row lock (and skipped for invalid OTPs).
        string? precomputedPasswordHash = null;
        var preCheckNow = timeProvider.GetUtcNow().UtcDateTime;

        var preCheckUser = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Email == normalizedEmail)
            .Select(u => new { u.Id, u.IsActive, u.IsEmailVerified })
            .FirstOrDefaultAsync(cancellationToken);

        if (preCheckUser is not null && preCheckUser.IsActive && preCheckUser.IsEmailVerified)
        {
            var preActiveToken = await dbContext.PasswordResetTokens
                .AsNoTracking()
                .Where(t => t.UserId == preCheckUser.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null)
                .Select(t => new { t.Id, t.TokenHash, t.ExpiresAtUtc })
                .FirstOrDefaultAsync(cancellationToken);

            if (preActiveToken is not null &&
                preActiveToken.ExpiresAtUtc > preCheckNow &&
                tokenService.VerifyOtpHash(
                    TokenService.PasswordResetOtpPurpose,
                    preActiveToken.Id,
                    preCheckUser.Id,
                    code,
                    preActiveToken.TokenHash))
            {
                precomputedPasswordHash = passwordHasher.HashPassword(
                    new User { Id = preCheckUser.Id, Email = normalizedEmail },
                    request.NewPassword);
            }
        }

        // Phase 2 (short locked critical section): re-validate ALL authoritative state under FOR UPDATE lock.
        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var lockedUserId = await LockUserByEmailForUpdateAsync(normalizedEmail, cancellationToken);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        if (lockedUserId is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidResetCodeMessage);
        }

        var user = await dbContext.Users
            .SingleOrDefaultAsync(u => u.Id == lockedUserId.Value, cancellationToken);

        // Defensive check: reject inactive or unverified accounts consistently with anti-enumeration.
        if (user is null || !user.IsActive || !user.IsEmailVerified)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidResetCodeMessage);
        }

        var activeToken = await dbContext.PasswordResetTokens
            .SingleOrDefaultAsync(
                t => t.UserId == user.Id && t.ConsumedAtUtc == null && t.RevokedAtUtc == null,
                cancellationToken);

        if (activeToken is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            throw new ValidationException(GenericInvalidResetCodeMessage);
        }

        if (activeToken.ExpiresAtUtc <= now)
        {
            activeToken.RevokedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new ValidationException(GenericInvalidResetCodeMessage);
        }

        var isValid = tokenService.VerifyOtpHash(
            TokenService.PasswordResetOtpPurpose,
            activeToken.Id,
            user.Id,
            code,
            activeToken.TokenHash);

        if (!isValid)
        {
            activeToken.AttemptCount++;
            if (activeToken.AttemptCount >= options.MaxPasswordResetAttempts)
            {
                activeToken.RevokedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
                logger.LogWarning(
                    "Password reset token {TokenId} for user {UserId} revoked after reaching max attempts ({MaxAttempts}).",
                    activeToken.Id,
                    user.Id,
                    options.MaxPasswordResetAttempts);
            }

            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);
            throw new ValidationException(GenericInvalidResetCodeMessage);
        }

        // If a brand-new matching token appeared between pre-check and lock acquisition, compute hash safely now.
        var finalPasswordHash = precomputedPasswordHash ?? passwordHasher.HashPassword(user, request.NewPassword);

        activeToken.ConsumedAtUtc = ClampAtOrAfter(now, activeToken.CreatedAtUtc);
        user.PasswordHash = finalPasswordHash;
        user.PasswordChangedAtUtc = now;
        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.TokenVersion++;

        var activeRefreshTokens = await dbContext.RefreshTokens
            .Where(rt => rt.UserId == user.Id && rt.RevokedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (var refreshToken in activeRefreshTokens)
        {
            refreshToken.RevokedAtUtc = ClampAtOrAfter(now, refreshToken.CreatedAtUtc);
            refreshToken.RevokedReason = "PasswordReset";
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        logger.LogInformation(
            "Password reset completed for user {UserId}. Revoked {RevokedCount} active refresh tokens.",
            user.Id,
            activeRefreshTokens.Count);

        return new AuthMessageResponseDto("Password has been reset successfully. Please sign in with your new password.");
    }

    public async Task<UserProfileDto> GetCurrentUserAsync(CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var user = await dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken)
            ?? throw new NotFoundException("User profile not found.");

        return MapToProfileDto(user);
    }

    private async Task<Guid?> LockUserByEmailForUpdateAsync(string normalizedEmail, CancellationToken cancellationToken)
    {
        var ids = await dbContext.Database
            .SqlQuery<Guid>($"SELECT id AS \"Value\" FROM users WHERE email = {normalizedEmail} FOR UPDATE")
            .ToListAsync(cancellationToken);

        return ids.Count > 0 ? ids[0] : null;
    }

    private async Task<Guid?> LockUserByIdForUpdateAsync(Guid userId, CancellationToken cancellationToken)
    {
        var ids = await dbContext.Database
            .SqlQuery<Guid>($"SELECT id AS \"Value\" FROM users WHERE id = {userId} FOR UPDATE")
            .ToListAsync(cancellationToken);

        return ids.Count > 0 ? ids[0] : null;
    }

    private async Task EnforceActiveRefreshTokenCapAsync(
        Guid userId,
        int maxActiveTokens,
        DateTime now,
        CancellationToken cancellationToken)
    {
        var activeTokens = await dbContext.RefreshTokens
            .Where(rt => rt.UserId == userId && rt.RevokedAtUtc == null && rt.ExpiresAtUtc > now)
            .OrderBy(rt => rt.CreatedAtUtc)
            .ToListAsync(cancellationToken);

        var tokensToRevokeCount = activeTokens.Count - maxActiveTokens + 1;
        if (tokensToRevokeCount <= 0)
        {
            return;
        }

        for (var i = 0; i < tokensToRevokeCount; i++)
        {
            activeTokens[i].RevokedAtUtc = ClampAtOrAfter(now, activeTokens[i].CreatedAtUtc);
            activeTokens[i].RevokedReason = "SessionLimitExceeded";
        }
    }

    private async Task SendEmailOrCompensateTokenAsync(
        EmailMessage emailMessage,
        Func<Task> compensateAsync,
        string operationName,
        Guid userId,
        CancellationToken cancellationToken)
    {
        try
        {
            await emailSender.SendAsync(emailMessage, cancellationToken);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            logger.LogError(
                ex,
                "Email delivery failed during {Operation} for user {UserId}. Revoking undelivered token so user can retry safely.",
                operationName,
                userId);

            try
            {
                await compensateAsync();
            }
            catch (Exception compEx) when (compEx is not OperationCanceledException)
            {
                logger.LogError(
                    compEx,
                    "Failed compensating revocation after email delivery failure for user {UserId}.",
                    userId);
            }

            throw new ServiceUnavailableException(GenericEmailDeliveryUnavailableMessage);
        }
    }

    private async Task CompensateUndeliveredVerificationTokenAsync(Guid tokenId, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var token = await dbContext.EmailVerificationTokens
            .SingleOrDefaultAsync(t => t.Id == tokenId && t.ConsumedAtUtc == null && t.RevokedAtUtc == null, cancellationToken);

        if (token is not null)
        {
            token.RevokedAtUtc = ClampAtOrAfter(now, token.CreatedAtUtc);
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    private async Task CompensateUndeliveredPasswordResetTokenAsync(Guid tokenId, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var token = await dbContext.PasswordResetTokens
            .SingleOrDefaultAsync(t => t.Id == tokenId && t.ConsumedAtUtc == null && t.RevokedAtUtc == null, cancellationToken);

        if (token is not null)
        {
            token.RevokedAtUtc = ClampAtOrAfter(now, token.CreatedAtUtc);
            await dbContext.SaveChangesAsync(cancellationToken);
        }
    }

    /// <summary>
    /// Identifies a latest-issued OTP token that was revoked specifically by post-commit SMTP delivery failure compensation:
    /// revoked while unconsumed, unexpired, and with zero verification attempts.
    /// (Superseded tokens are never the latest row, expired tokens have ExpiresAtUtc &lt;= now, and exhausted tokens have AttemptCount &gt; 0.)
    /// </summary>
    internal static bool IsDeliveryCompensatedToken(
        DateTime? revokedAtUtc,
        DateTime? consumedAtUtc,
        int attemptCount,
        DateTime expiresAtUtc,
        DateTime nowUtc) =>
        revokedAtUtc.HasValue &&
        !consumedAtUtc.HasValue &&
        attemptCount == 0 &&
        expiresAtUtc > nowUtc;

    private void PerformDummyPasswordVerification(string providedPassword)
    {
        var dummyUser = new User { Email = "timing-dummy@ogr.iu.edu.tr", FullName = "Dummy" };
        if (_cachedDummyPasswordHash is null)
        {
            lock (DummyHashLock)
            {
                _cachedDummyPasswordHash ??= passwordHasher.HashPassword(dummyUser, "Timing-Defense-Dummy-Pass-2026!");
            }
        }

        _ = passwordHasher.VerifyHashedPassword(dummyUser, _cachedDummyPasswordHash, providedPassword);
    }

    private string? ResolveClientIpAddress()
    {
        var ip = httpContextAccessor.HttpContext?.Connection.RemoteIpAddress?.ToString();
        if (string.IsNullOrWhiteSpace(ip))
        {
            return null;
        }

        return ip.Length <= 64 ? ip : ip[..64];
    }

    internal static DateTime ClampAtOrAfter(DateTime candidateUtc, DateTime floorUtc) =>
        candidateUtc >= floorUtc ? candidateUtc : floorUtc;

    private static bool IsPostgresUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException pgEx &&
        pgEx.SqlState == PostgresErrorCodes.UniqueViolation;

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static UserProfileDto MapToProfileDto(User user) =>
        new(
            user.Id,
            user.Email,
            user.FullName,
            user.University,
            user.Faculty,
            user.Department,
            user.Grade,
            user.AvatarUrl,
            user.Role,
            user.IsEmailVerified,
            user.IsVerifiedStudent,
            user.CreatedAtUtc,
            user.UpdatedAtUtc);
}
