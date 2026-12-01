using IUShare.API.Data;
using IUShare.API.Exceptions;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// TEMPORARY Phase 2 Development/Testing-only identity provider.
/// Reads the <c>X-Dev-User-Id</c> request header strictly when BOTH:
/// 1) the host environment is Development or Testing, AND
/// 2) configuration flag <c>DevIdentity:Enabled</c> is explicitly <c>true</c>.
/// Otherwise every call is rejected with 401 Unauthorized.
/// Replaced by JWT authentication in Phase 3.
/// </summary>
public sealed class DevelopmentCurrentUserContext(
    IHttpContextAccessor httpContextAccessor,
    IHostEnvironment hostEnvironment,
    IConfiguration configuration,
    ApplicationDbContext dbContext) : ICurrentUserContext
{
    public const string DevUserIdHeaderName = "X-Dev-User-Id";
    public const string DevIdentityEnabledConfigKey = "DevIdentity:Enabled";

    private bool IsDevIdentityAllowed =>
        (hostEnvironment.IsDevelopment() || hostEnvironment.IsEnvironment("Testing")) &&
        configuration.GetValue<bool>(DevIdentityEnabledConfigKey);

    public async Task<Guid> GetRequiredUserIdAsync(CancellationToken cancellationToken = default)
    {
        if (!IsDevIdentityAllowed)
        {
            throw new UnauthorizedException(
                "Authentication is required. Temporary development identity is disabled in this environment.");
        }

        var httpContext = httpContextAccessor.HttpContext
            ?? throw new UnauthorizedException("No active HTTP request context is available.");

        if (!httpContext.Request.Headers.TryGetValue(DevUserIdHeaderName, out var headerValues))
        {
            throw new UnauthorizedException(
                $"Missing required development identity header '{DevUserIdHeaderName}'.");
        }

        var rawValue = headerValues.ToString().Trim();
        if (!Guid.TryParse(rawValue, out var userId) || userId == Guid.Empty)
        {
            throw new UnauthorizedException(
                $"Header '{DevUserIdHeaderName}' must contain a valid non-empty GUID.");
        }

        var user = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.IsActive })
            .FirstOrDefaultAsync(cancellationToken);

        if (user is null)
        {
            throw new UnauthorizedException("The specified development user does not exist.");
        }

        if (!user.IsActive)
        {
            throw new ForbiddenException("This user account is inactive.");
        }

        return user.Id;
    }

    public async Task<Guid?> GetOptionalUserIdAsync(CancellationToken cancellationToken = default)
    {
        if (!IsDevIdentityAllowed)
        {
            return null;
        }

        var httpContext = httpContextAccessor.HttpContext;
        if (httpContext is null ||
            !httpContext.Request.Headers.TryGetValue(DevUserIdHeaderName, out var headerValues))
        {
            return null;
        }

        var rawValue = headerValues.ToString().Trim();
        if (!Guid.TryParse(rawValue, out var userId) || userId == Guid.Empty)
        {
            return null;
        }

        var isActiveUser = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.IsActive, cancellationToken);

        return isActiveUser ? userId : null;
    }
}
