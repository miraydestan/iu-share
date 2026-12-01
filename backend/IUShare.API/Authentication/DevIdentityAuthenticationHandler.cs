using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using IUShare.API.Data;
using IUShare.API.Services.Implementations;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Authentication;

/// <summary>
/// Strictly Development/Testing fallback authentication handler for legacy Phase 2 X-Dev-User-Id tests.
/// Never active in Production or when Authorization header is present, and always fails closed unless BOTH:
/// 1) Environment is Development or Testing, AND
/// 2) Configuration flag DevIdentity:Enabled is true.
/// </summary>
public sealed class DevIdentityAuthenticationHandler(
    IOptionsMonitor<AuthenticationSchemeOptions> options,
    ILoggerFactory logger,
    UrlEncoder encoder,
    IHostEnvironment hostEnvironment,
    IConfiguration configuration,
    ApplicationDbContext dbContext)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    public const string SchemeName = "DevIdentity";

    private static readonly JsonSerializerOptions ProblemJsonOptions = new(JsonSerializerDefaults.Web);

    private bool IsDevIdentityAllowed =>
        (hostEnvironment.IsDevelopment() || hostEnvironment.IsEnvironment("Testing")) &&
        configuration.GetValue<bool>(DevelopmentCurrentUserContext.DevIdentityEnabledConfigKey);

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!IsDevIdentityAllowed)
        {
            return AuthenticateResult.NoResult();
        }

        if (!Request.Headers.TryGetValue(DevelopmentCurrentUserContext.DevUserIdHeaderName, out var headerValues))
        {
            return AuthenticateResult.NoResult();
        }

        var rawValue = headerValues.ToString().Trim();
        if (!Guid.TryParse(rawValue, out var userId) || userId == Guid.Empty)
        {
            return AuthenticateResult.Fail("Invalid development identity header.");
        }

        var user = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId)
            .Select(u => new { u.Id, u.Email, u.Role, u.IsActive })
            .FirstOrDefaultAsync(Context.RequestAborted);

        if (user is null)
        {
            return AuthenticateResult.Fail("Development user does not exist.");
        }

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new("role", user.Role.ToString())
        };

        var identity = new ClaimsIdentity(claims, SchemeName, JwtRegisteredClaimNames.Sub, "role");
        var principal = new ClaimsPrincipal(identity);
        return AuthenticateResult.Success(new AuthenticationTicket(principal, SchemeName));
    }

    protected override async Task HandleChallengeAsync(AuthenticationProperties properties)
    {
        if (Response.HasStarted)
        {
            return;
        }

        Response.StatusCode = StatusCodes.Status401Unauthorized;
        Response.ContentType = "application/problem+json";

        var problem = new ProblemDetails
        {
            Status = StatusCodes.Status401Unauthorized,
            Title = "Unauthorized",
            Detail = "Authentication is required to access this resource.",
            Instance = Request.Path
        };
        problem.Extensions["traceId"] = Context.TraceIdentifier;

        await Response.WriteAsync(
            JsonSerializer.Serialize(problem, ProblemJsonOptions),
            Context.RequestAborted);
    }
}
