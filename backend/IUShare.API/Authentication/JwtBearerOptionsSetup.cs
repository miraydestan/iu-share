using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using IUShare.API.Data;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace IUShare.API.Authentication;

public sealed class JwtBearerOptionsSetup(
    IOptions<JwtOptions> jwtOptions,
    IOptions<AuthSecurityOptions> securityOptions,
    TimeProvider timeProvider) : IConfigureNamedOptions<JwtBearerOptions>
{
    private static readonly JsonSerializerOptions ProblemJsonOptions = new(JsonSerializerDefaults.Web);

    public void Configure(JwtBearerOptions options) =>
        Configure(JwtBearerDefaults.AuthenticationScheme, options);

    public void Configure(string? name, JwtBearerOptions options)
    {
        if (!string.Equals(name, JwtBearerDefaults.AuthenticationScheme, StringComparison.Ordinal))
        {
            return;
        }

        var jwt = jwtOptions.Value;

        options.MapInboundClaims = false;
        options.RequireHttpsMetadata = false;
        options.SaveToken = false;

        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwt.Issuer,
            ValidateAudience = true,
            ValidAudience = jwt.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey)),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            RequireSignedTokens = true,
            RequireExpirationTime = true,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(jwt.ClockSkewSeconds),
            NameClaimType = JwtRegisteredClaimNames.Sub,
            RoleClaimType = "role",
            LifetimeValidator = (notBefore, expires, _, parameters) =>
            {
                var utcNow = timeProvider.GetUtcNow().UtcDateTime;
                var skew = parameters.ClockSkew;

                if (notBefore.HasValue && utcNow < notBefore.Value.ToUniversalTime().Subtract(skew))
                {
                    return false;
                }

                return expires.HasValue && utcNow <= expires.Value.ToUniversalTime().Add(skew);
            }
        };

        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                // SignalR WebSocket/SSE clients pass the JWT via access_token on the hub endpoint
                // when Authorization headers are unavailable in browser/WebSocket upgrade requests.
                if (string.IsNullOrEmpty(context.Token) &&
                    !context.Request.Headers.ContainsKey("Authorization") &&
                    context.HttpContext.Request.Path.StartsWithSegments(Hubs.ChatHub.HubRoute))
                {
                    var accessToken = context.Request.Query["access_token"];
                    if (!string.IsNullOrWhiteSpace(accessToken))
                    {
                        context.Token = accessToken;
                    }
                }

                return Task.CompletedTask;
            },
            OnTokenValidated = async context =>
            {
                var subValue =
                    context.Principal?.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
                    context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);

                if (!Guid.TryParse(subValue, out var userId) || userId == Guid.Empty)
                {
                    context.Fail("Invalid subject claim.");
                    return;
                }

                var versionValue = context.Principal?.FindFirstValue(TokenService.TokenVersionClaimType);
                if (!int.TryParse(versionValue, NumberStyles.None, CultureInfo.InvariantCulture, out var tokenVersion))
                {
                    context.Fail("Missing or invalid token version claim.");
                    return;
                }

                var dbContext = context.HttpContext.RequestServices.GetRequiredService<ApplicationDbContext>();
                var userState = await dbContext.Users
                    .AsNoTracking()
                    .Where(u => u.Id == userId)
                    .Select(u => new { u.IsActive, u.IsEmailVerified, u.TokenVersion, u.Role })
                    .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

                if (userState is null)
                {
                    context.Fail("Authenticated user no longer exists.");
                    return;
                }

                if (userState.TokenVersion != tokenVersion)
                {
                    context.Fail("Access token has been revoked.");
                    return;
                }

                if (!userState.IsActive)
                {
                    context.Fail("User account is inactive.");
                    return;
                }

                if (securityOptions.Value.RequireVerifiedEmailForLogin && !userState.IsEmailVerified)
                {
                    context.Fail("User email is not verified.");
                    return;
                }

                // Keep role claim synchronized with current database role to prevent stale privilege elevation.
                if (context.Principal?.Identity is ClaimsIdentity identity)
                {
                    var existingRoleClaims = identity.FindAll("role").ToList();
                    foreach (var claim in existingRoleClaims)
                    {
                        identity.RemoveClaim(claim);
                    }

                    identity.AddClaim(new Claim("role", userState.Role.ToString()));

                    var existingVerifiedClaims = identity.FindAll(TokenService.EmailVerifiedClaimType).ToList();
                    foreach (var claim in existingVerifiedClaims)
                    {
                        identity.RemoveClaim(claim);
                    }

                    identity.AddClaim(new Claim(
                        TokenService.EmailVerifiedClaimType,
                        userState.IsEmailVerified ? "true" : "false"));
                }

                // Store live DB-validated state strictly in current HttpContext.Items so JwtCurrentUserContext
                // avoids a duplicate Users table lookup within the same HTTP request.
                context.HttpContext.Items[ValidatedAuthUser.HttpContextItemKey] = new ValidatedAuthUser(
                    userId,
                    userState.IsActive,
                    userState.IsEmailVerified,
                    userState.TokenVersion,
                    userState.Role);
            },
            OnChallenge = async context =>
            {
                context.HandleResponse();
                if (context.Response.HasStarted)
                {
                    return;
                }

                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                context.Response.ContentType = "application/problem+json";

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status401Unauthorized,
                    Title = "Unauthorized",
                    Detail = "Authentication is required to access this resource.",
                    Instance = context.Request.Path
                };
                problem.Extensions["traceId"] = context.HttpContext.TraceIdentifier;

                await context.Response.WriteAsync(
                    JsonSerializer.Serialize(problem, ProblemJsonOptions),
                    context.HttpContext.RequestAborted);
            },
            OnForbidden = async context =>
            {
                if (context.Response.HasStarted)
                {
                    return;
                }

                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/problem+json";

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status403Forbidden,
                    Title = "Forbidden",
                    Detail = "You do not have permission to access this resource.",
                    Instance = context.Request.Path
                };
                problem.Extensions["traceId"] = context.HttpContext.TraceIdentifier;

                await context.Response.WriteAsync(
                    JsonSerializer.Serialize(problem, ProblemJsonOptions),
                    context.HttpContext.RequestAborted);
            }
        };
    }
}
