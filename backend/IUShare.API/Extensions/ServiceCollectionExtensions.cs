using System.Net;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;

namespace IUShare.API.Extensions;

public static class ServiceCollectionExtensions
{
    public const string DatabaseHealthCheckName = "postgresql";
    public const string DatabaseHealthCheckTag = "database";
    public const string ListingViewsRateLimitPolicy = "listing-views";
    public const string KnownProxiesConfigKey = "ReverseProxy:KnownProxies";

    private static readonly JsonSerializerOptions ProblemJsonOptions = new(JsonSerializerDefaults.Web);

    public static IServiceCollection AddApiServices(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddHttpContextAccessor();
        services.AddMemoryCache(options => options.SizeLimit = 100_000);
        services.AddProblemDetails();

        // Only trust X-Forwarded-For / X-Forwarded-Proto from explicitly configured reverse proxies.
        // Default loopback entries are cleared, and UseForwardedHeaders() is only activated in Program.cs
        // when at least one valid proxy IP is explicitly configured in ReverseProxy:KnownProxies.
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();
            options.ForwardLimit = 1;

            foreach (var ip in GetConfiguredTrustedProxies(configuration))
            {
                options.KnownProxies.Add(ip);
            }
        });

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellationToken) =>
            {
                context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
                context.HttpContext.Response.ContentType = "application/problem+json";

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "Too Many Requests",
                    Detail = "Rate limit exceeded. Please try again shortly.",
                    Instance = context.HttpContext.Request.Path
                };
                problem.Extensions["traceId"] = context.HttpContext.TraceIdentifier;

                await context.HttpContext.Response.WriteAsync(
                    JsonSerializer.Serialize(problem, ProblemJsonOptions),
                    cancellationToken);
            };

            // Global safety net partitioned strictly by validated authenticated principal or RemoteIpAddress
            // (never raw client headers such as X-Dev-User-Id or untrusted X-Forwarded-For).
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
            {
                var partitionKey = ResolveRateLimitPartitionKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"global:{partitionKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 600,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(ListingViewsRateLimitPolicy, httpContext =>
            {
                var partitionKey = ResolveRateLimitPartitionKey(httpContext);

                return RateLimitPartition.GetFixedWindowLimiter(
                    $"views:{partitionKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 60,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });
        });

        services
            .AddControllers()
            .AddJsonOptions(options =>
            {
                options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
            })
            .ConfigureApiBehaviorOptions(options =>
            {
                options.InvalidModelStateResponseFactory = context =>
                {
                    var problemDetails = new ValidationProblemDetails(context.ModelState)
                    {
                        Status = StatusCodes.Status400BadRequest,
                        Title = "Validation Failed",
                        Detail = "One or more request parameters are invalid.",
                        Instance = context.HttpContext.Request.Path
                    };
                    problemDetails.Extensions["traceId"] = context.HttpContext.TraceIdentifier;
                    return new BadRequestObjectResult(problemDetails)
                    {
                        ContentTypes = { "application/problem+json" }
                    };
                };
            });

        services.AddOpenApi(options =>
        {
            options.AddDocumentTransformer((document, _, _) =>
            {
                document.Info.Title = "IUShare API";
                document.Info.Version = "v1";
                document.Info.Description =
                    "IUShare university marketplace REST API (Phase 2). " +
                    "Write and user-scoped endpoints currently use the temporary Development-only 'X-Dev-User-Id' header " +
                    "and will transition to JWT Bearer authentication in Phase 3.";
                return Task.CompletedTask;
            });
        });

        return services;
    }

    public const int PasswordHasherIterationCount = 220_000;

    public static IServiceCollection AddAuthenticationFoundation(this IServiceCollection services)
    {
        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<JwtOptions>, JwtOptionsValidator>());
        services.AddOptions<JwtOptions>()
            .BindConfiguration(JwtOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<EmailOptions>, EmailOptionsValidator>());
        services.AddOptions<EmailOptions>()
            .BindConfiguration(EmailOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<AuthSecurityOptions>, AuthSecurityOptionsValidator>());
        services.AddOptions<AuthSecurityOptions>()
            .BindConfiguration(AuthSecurityOptions.SectionName)
            .ValidateOnStart();

        // Phase 3.1 foundational service registrations; full JWT/auth flows will be wired in Phase 3.2+.
        services.Configure<PasswordHasherOptions>(options =>
        {
            options.CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3;
            options.IterationCount = PasswordHasherIterationCount;
        });

        services.TryAddSingleton(TimeProvider.System);
        services.TryAddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();

        return services;
    }

    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.AddScoped<ICurrentUserContext, DevelopmentCurrentUserContext>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IListingService, ListingService>();
        services.AddScoped<IListingImageService, ListingImageService>();
        services.AddScoped<IFavoriteService, FavoriteService>();
        services.AddScoped<IBorrowService, BorrowService>();
        services.AddScoped<IMessagingService, MessagingService>();
        services.AddScoped<INotificationService, NotificationService>();

        return services;
    }

    public static IServiceCollection AddDatabase(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<ApplicationDbContext>((serviceProvider, options) =>
        {
            var effectiveConfiguration = serviceProvider.GetService<IConfiguration>() ?? configuration;
            var connectionString = effectiveConfiguration.GetConnectionString("DefaultConnection");

            if (!string.IsNullOrWhiteSpace(connectionString))
            {
                options.UseNpgsql(connectionString);
            }
            else
            {
                options.UseNpgsql();
            }
        });

        services
            .AddHealthChecks()
            .AddCheck<DatabaseHealthCheck>(
                DatabaseHealthCheckName,
                tags: [DatabaseHealthCheckTag]);

        return services;
    }

    public static bool HasConfiguredTrustedProxies(IConfiguration configuration) =>
        GetConfiguredTrustedProxies(configuration).Count > 0;

    private static List<IPAddress> GetConfiguredTrustedProxies(IConfiguration configuration)
    {
        var result = new List<IPAddress>();
        var configuredProxies = configuration.GetSection(KnownProxiesConfigKey).Get<string[]>();
        if (configuredProxies is { Length: > 0 })
        {
            foreach (var entry in configuredProxies)
            {
                if (IPAddress.TryParse(entry?.Trim(), out var ip))
                {
                    result.Add(ip);
                }
            }
        }

        return result;
    }

    private static string ResolveRateLimitPartitionKey(HttpContext httpContext)
    {
        // Phase 3 readiness: use authenticated, framework-validated principal claims when present.
        // Never trust raw unvalidated client headers (such as X-Dev-User-Id).
        if (httpContext.User.Identity?.IsAuthenticated == true)
        {
            var authenticatedUserId =
                httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                httpContext.User.FindFirstValue("sub");

            if (!string.IsNullOrWhiteSpace(authenticatedUserId))
            {
                return $"auth:{authenticatedUserId.Trim()}";
            }
        }

        return $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}";
    }
}
