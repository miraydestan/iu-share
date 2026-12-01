using IUShare.API.Models.Enums;

namespace IUShare.API.Authentication;

public static class AuthorizationPolicies
{
    public const string PolicySchemeName = "IUShareAuth";
    public const string VerifiedUser = "VerifiedUser";
    public const string AdminOnly = "AdminOnly";
    public const string StudentOrAdmin = "StudentOrAdmin";
}

/// <summary>
/// Request-scoped snapshot populated strictly from live PostgreSQL state inside JwtBearerEvents.OnTokenValidated.
/// Stored exclusively in HttpContext.Items for the lifetime of a single HTTP request (never cached across requests).
/// </summary>
internal sealed record ValidatedAuthUser(
    Guid UserId,
    bool IsActive,
    bool IsEmailVerified,
    int TokenVersion,
    UserRole Role)
{
    public const string HttpContextItemKey = "__IUShare.ValidatedAuthUser";
}
