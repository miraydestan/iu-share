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
    IOptions<AuthSecurityOptions> securityOptions) : ICurrentUserContext
{
    public async Task<Guid> GetRequiredUserIdAsync(CancellationToken cancellationToken = default)
    {
        var httpContext = httpContextAccessor.HttpContext
            ?? throw new UnauthorizedException("No active HTTP request context is available.");

        var principal = httpContext.User;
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

        if (!isDevScheme &&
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
        var principal = httpContext?.User;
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

        if (!isDevScheme &&
            httpContext!.Items.TryGetValue(ValidatedAuthUser.HttpContextItemKey, out var validatedObj) &&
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
}
