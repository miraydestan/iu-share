using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using IUShare.API.Authentication;
using IUShare.API.Data;
using IUShare.API.Exceptions;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Resolves the acting user identity strictly from validated ASP.NET Core authentication claims.
/// Never trusts raw unvalidated client headers.
/// </summary>
public sealed class JwtCurrentUserContext(
    IHttpContextAccessor httpContextAccessor,
    ApplicationDbContext dbContext,
    IOptions<AuthSecurityOptions> securityOptions,
    SignalRInvocationPrincipalAccessor? signalRPrincipalAccessor = null,
    IOptions<JwtOptions>? jwtOptions = null,
    TimeProvider? timeProvider = null) : ICurrentUserContext
{
    public async Task<Guid> GetRequiredUserIdAsync(CancellationToken cancellationToken = default)
    {
        var httpContext = httpContextAccessor.HttpContext;
        var isSignalRInvocation = signalRPrincipalAccessor?.Principal is not null;

        if (isSignalRInvocation && signalRPrincipalAccessor!.ValidatedUserId is { } cachedSignalRUserId)
        {
            return cachedSignalRUserId;
        }

        var principal = isSignalRInvocation
            ? signalRPrincipalAccessor!.Principal!
            : httpContext?.User
                ?? throw new UnauthorizedException("No active request or hub context is available.");

        if (principal.Identity?.IsAuthenticated != true)
        {
            throw new UnauthorizedException("Authentication is required.");
        }

        var subValue =
            principal.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
            principal.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!Guid.TryParse(subValue, out var userId) || userId == Guid.Empty)
        {
            throw new UnauthorizedException("Authenticated principal does not contain a valid user identifier.");
        }

        var isDevScheme = string.Equals(
            principal.Identity.AuthenticationType,
            DevIdentityAuthenticationHandler.SchemeName,
            StringComparison.Ordinal);

        if (isSignalRInvocation && !isDevScheme)
        {
            ValidateTokenLifetime(principal);
        }

        // Only reuse the per-HTTP-request ValidatedAuthUser snapshot for non-SignalR HTTP requests.
        // Persistent SignalR WebSocket connections keep the upgrade HttpContext alive across hub calls,
        // so hub invocations must ALWAYS query live database state (IsActive, IsEmailVerified, TokenVersion).
        if (!isSignalRInvocation &&
            !isDevScheme &&
            httpContext is not null &&
            httpContext.Items.TryGetValue(ValidatedAuthUser.HttpContextItemKey, out var validatedObj) &&
            validatedObj is ValidatedAuthUser validated &&
            validated.UserId == userId)
        {
            return ValidateResolvedUser(
                validated.UserId,
                validated.IsActive,
                validated.IsEmailVerified,
                validated.TokenVersion,
                principal,
                isDevScheme: false);
        }

        var user = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.IsActive, u.IsEmailVerified, u.TokenVersion })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
        {
            throw new UnauthorizedException("Authenticated user account does not exist.");
        }

        return ValidateResolvedUser(
            user.Id,
            user.IsActive,
            user.IsEmailVerified,
            user.TokenVersion,
            principal,
            isDevScheme);
    }

    public async Task<Guid?> GetOptionalUserIdAsync(CancellationToken cancellationToken = default)
    {
        var httpContext = httpContextAccessor.HttpContext;
        var isSignalRInvocation = signalRPrincipalAccessor?.Principal is not null;

        if (isSignalRInvocation && signalRPrincipalAccessor!.ValidatedUserId is { } cachedSignalRUserId)
        {
            return cachedSignalRUserId;
        }

        var principal = isSignalRInvocation
            ? signalRPrincipalAccessor!.Principal
            : httpContext?.User;
        if (principal?.Identity?.IsAuthenticated != true)
        {
            return null;
        }

        var subValue =
            principal.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
            principal.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!Guid.TryParse(subValue, out var userId) || userId == Guid.Empty)
        {
            return null;
        }

        var isDevScheme = string.Equals(
            principal.Identity.AuthenticationType,
            DevIdentityAuthenticationHandler.SchemeName,
            StringComparison.Ordinal);

        if (isSignalRInvocation && !isDevScheme && !IsTokenLifetimeValid(principal))
        {
            return null;
        }

        if (!isSignalRInvocation &&
            !isDevScheme &&
            httpContext is not null &&
            httpContext.Items.TryGetValue(ValidatedAuthUser.HttpContextItemKey, out var validatedObj) &&
            validatedObj is ValidatedAuthUser validated &&
            validated.UserId == userId)
        {
            return IsValidOptionalUser(
                validated.IsActive,
                validated.IsEmailVerified,
                validated.TokenVersion,
                principal,
                isDevScheme: false)
                ? validated.UserId
                : null;
        }

        var user = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && u.IsActive)
            .Select(u => new { u.Id, u.IsEmailVerified, u.TokenVersion })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
        {
            return null;
        }

        return IsValidOptionalUser(
            isActive: true,
            user.IsEmailVerified,
            user.TokenVersion,
            principal,
            isDevScheme)
            ? user.Id
            : null;
    }

    private Guid ValidateResolvedUser(
        Guid userId,
        bool isActive,
        bool isEmailVerified,
        int dbTokenVersion,
        ClaimsPrincipal principal,
        bool isDevScheme)
    {
        if (!isActive)
        {
            throw new ForbiddenException("This user account is inactive.");
        }

        if (!isDevScheme)
        {
            var versionClaim = principal.FindFirstValue(TokenService.TokenVersionClaimType);
            if (!int.TryParse(versionClaim, NumberStyles.None, CultureInfo.InvariantCulture, out var tokenVersion) ||
                tokenVersion != dbTokenVersion)
            {
                throw new UnauthorizedException("Access token has been revoked.");
            }

            if (securityOptions.Value.RequireVerifiedEmailForLogin && !isEmailVerified)
            {
                throw new ForbiddenException("Email verification is required.");
            }
        }

        return userId;
    }

    private bool IsValidOptionalUser(
        bool isActive,
        bool isEmailVerified,
        int dbTokenVersion,
        ClaimsPrincipal principal,
        bool isDevScheme)
    {
        if (!isActive)
        {
            return false;
        }

        if (!isDevScheme)
        {
            var versionClaim = principal.FindFirstValue(TokenService.TokenVersionClaimType);
            if (!int.TryParse(versionClaim, NumberStyles.None, CultureInfo.InvariantCulture, out var tokenVersion) ||
                tokenVersion != dbTokenVersion)
            {
                return false;
            }

            if (securityOptions.Value.RequireVerifiedEmailForLogin && !isEmailVerified)
            {
                return false;
            }
        }

        return true;
    }

    private void ValidateTokenLifetime(ClaimsPrincipal principal)
    {
        if (!IsTokenLifetimeValid(principal))
        {
            throw new UnauthorizedException("Access token has expired.");
        }
    }

    private bool IsTokenLifetimeValid(ClaimsPrincipal principal)
    {
        var expClaim = principal.FindFirstValue(JwtRegisteredClaimNames.Exp);
        if (!long.TryParse(expClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var expUnixSeconds))
        {
            return false;
        }

        var now = (timeProvider ?? TimeProvider.System).GetUtcNow();
        var clockSkew = TimeSpan.FromSeconds(jwtOptions?.Value.ClockSkewSeconds ?? 30);

        var expiresAt = DateTimeOffset.FromUnixTimeSeconds(expUnixSeconds);
        if (now > expiresAt.Add(clockSkew))
        {
            return false;
        }

        var nbfClaim = principal.FindFirstValue(JwtRegisteredClaimNames.Nbf);
        if (!string.IsNullOrWhiteSpace(nbfClaim) &&
            long.TryParse(nbfClaim, NumberStyles.Integer, CultureInfo.InvariantCulture, out var nbfUnixSeconds))
        {
            var notBefore = DateTimeOffset.FromUnixTimeSeconds(nbfUnixSeconds);
            if (now < notBefore.Subtract(clockSkew))
            {
                return false;
            }
        }

        return true;
    }
}
