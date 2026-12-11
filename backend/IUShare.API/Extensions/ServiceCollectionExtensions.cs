using System.Net;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Azure.Storage.Blobs;
using IUShare.API.Authentication;
using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;

namespace IUShare.API.Extensions;

public static class ServiceCollectionExtensions
{
    public const string DatabaseHealthCheckName = "postgresql";
    public const string DatabaseHealthCheckTag = "database";
    public const string ListingViewsRateLimitPolicy = "listing-views";
    public const string AuthRegisterRateLimitPolicy = "auth-register";
    public const string AuthLoginRateLimitPolicy = "auth-login";
    public const string AuthOtpRateLimitPolicy = "auth-otp";
    public const string AuthRefreshRateLimitPolicy = "auth-refresh";
    public const string MessagingSendRateLimitPolicy = "messaging-send";
    public const string MediaUploadRateLimitPolicy = "media-upload";
    public const string CorsPolicyName = "IUShareCors";
    public const string KnownProxiesConfigKey = "ReverseProxy:KnownProxies";
    public const string KnownNetworksConfigKey = "ReverseProxy:KnownNetworks";
    public const string ForwardLimitConfigKey = "ReverseProxy:ForwardLimit";

    private static readonly JsonSerializerOptions ProblemJsonOptions = new(JsonSerializerDefaults.Web);

    public static IServiceCollection AddApiServices(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment? hostEnvironment = null)
    {
        services.AddHttpContextAccessor();
        services.AddMemoryCache(options => options.SizeLimit = 100_000);
        services.AddProblemDetails();

        // Only trust X-Forwarded-For / X-Forwarded-Proto from explicitly configured reverse proxies or networks.
        // Default loopback entries are cleared, and UseForwardedHeaders() is only activated in Program.cs
        // when at least one valid proxy IP (ReverseProxy:KnownProxies) or CIDR network (ReverseProxy:KnownNetworks)
        // is explicitly configured.
        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.KnownProxies.Clear();
            options.KnownIPNetworks.Clear();

            var configuredForwardLimit = configuration.GetValue<int?>(ForwardLimitConfigKey);
            options.ForwardLimit = configuredForwardLimit is >= 1 and <= 5
                ? configuredForwardLimit.Value
                : 1;

            foreach (var ip in GetConfiguredTrustedProxies(configuration))
            {
                options.KnownProxies.Add(ip);
            }

            foreach (var network in GetConfiguredTrustedNetworks(configuration))
            {
                options.KnownIPNetworks.Add(network);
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

            options.AddPolicy(AuthRegisterRateLimitPolicy, httpContext =>
            {
                var authSecurity = httpContext.RequestServices.GetRequiredService<IOptions<AuthSecurityOptions>>().Value;
                var ipKey = ResolveIpRateLimitKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"auth-register:{ipKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = authSecurity.RegisterRateLimitPermits,
                        Window = TimeSpan.FromMinutes(authSecurity.RegisterRateLimitWindowMinutes),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(AuthLoginRateLimitPolicy, httpContext =>
            {
                var authSecurity = httpContext.RequestServices.GetRequiredService<IOptions<AuthSecurityOptions>>().Value;
                var ipKey = ResolveIpRateLimitKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"auth-login:{ipKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = authSecurity.LoginRateLimitPermits,
                        Window = TimeSpan.FromMinutes(authSecurity.LoginRateLimitWindowMinutes),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(AuthOtpRateLimitPolicy, httpContext =>
            {
                var authSecurity = httpContext.RequestServices.GetRequiredService<IOptions<AuthSecurityOptions>>().Value;
                var ipKey = ResolveIpRateLimitKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"auth-otp:{ipKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = authSecurity.OtpRateLimitPermits,
                        Window = TimeSpan.FromMinutes(authSecurity.OtpRateLimitWindowMinutes),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(AuthRefreshRateLimitPolicy, httpContext =>
            {
                var authSecurity = httpContext.RequestServices.GetRequiredService<IOptions<AuthSecurityOptions>>().Value;
                var ipKey = ResolveIpRateLimitKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"auth-refresh:{ipKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = authSecurity.RefreshRateLimitPermits,
                        Window = TimeSpan.FromMinutes(authSecurity.RefreshRateLimitWindowMinutes),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(MessagingSendRateLimitPolicy, httpContext =>
            {
                var partitionKey = ResolveRateLimitPartitionKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"messaging-send:{partitionKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 60,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });

            options.AddPolicy(MediaUploadRateLimitPolicy, httpContext =>
            {
                var partitionKey = ResolveRateLimitPartitionKey(httpContext);
                return RateLimitPartition.GetFixedWindowLimiter(
                    $"media-upload:{partitionKey}",
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 30,
                        Window = TimeSpan.FromMinutes(5),
                        QueueLimit = 0,
                        AutoReplenishment = true
                    });
            });
        });

        services.AddCors();
        services.AddOptions<CorsOptions>()
            .Configure<IConfiguration, IHostEnvironment>((corsOptions, effectiveConfig, effectiveEnv) =>
            {
                var configuredOrigins = effectiveConfig.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
                var isDevelopmentOrTesting =
                    effectiveEnv.IsDevelopment() ||
                    effectiveEnv.IsEnvironment("Testing");

                corsOptions.AddPolicy(CorsPolicyName, policy =>
                {
                    var normalizedOrigins = configuredOrigins
                        .Where(o => !string.IsNullOrWhiteSpace(o))
                        .Select(o => o.Trim().TrimEnd('/'))
                        .Distinct(StringComparer.OrdinalIgnoreCase)
                        .ToArray();

                    if (!isDevelopmentOrTesting)
                    {
                        // In Staging/Production, never allow localhost/loopback or non-HTTPS origins.
                        normalizedOrigins = normalizedOrigins
                            .Where(IsAllowedProductionCorsOrigin)
                            .ToArray();
                    }

                    if (normalizedOrigins.Length > 0)
                    {
                        policy
                            .WithOrigins(normalizedOrigins)
                            .AllowAnyHeader()
                            .AllowAnyMethod()
                            .AllowCredentials();
                    }
                    else if (isDevelopmentOrTesting)
                    {
                        policy
                            .WithOrigins("http://localhost:8081", "http://localhost:19006")
                            .AllowAnyHeader()
                            .AllowAnyMethod()
                            .AllowCredentials();
                    }
                });
            });

        services
            .AddSignalR(options =>
            {
                options.MaximumReceiveMessageSize = 64 * 1024;
                options.EnableDetailedErrors = false;
                options.AddFilter<SignalRPrincipalHubFilter>();
            })
            .AddJsonProtocol(options =>
            {
                options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter());
            });

        services.AddSingleton<IUserIdProvider, SubClaimUserIdProvider>();
        services.AddScoped<SignalRInvocationPrincipalAccessor>();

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
                    "IUShare university marketplace REST API (Phase 3). " +
                    "Protected endpoints use JWT Bearer authentication with verified Istanbul University student accounts.";

                document.Components ??= new OpenApiComponents();
                document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
                document.Components.SecuritySchemes[JwtBearerDefaults.AuthenticationScheme] = new OpenApiSecurityScheme
                {
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT",
                    Description = "Enter a valid JWT access token obtained from POST /api/auth/login."
                };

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

        services.Configure<PasswordHasherOptions>(options =>
        {
            options.CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3;
            options.IterationCount = PasswordHasherIterationCount;
        });

        services.TryAddSingleton(TimeProvider.System);
        services.TryAddSingleton<IPasswordHasher<User>, PasswordHasher<User>>();
        services.TryAddSingleton<IUniversityEmailValidator, UniversityEmailValidator>();
        services.TryAddSingleton<ITokenService, TokenService>();
        services.TryAddSingleton<IEmailTemplateRenderer, EmailTemplateRenderer>();

        services.TryAddScoped<SmtpEmailSender>();
        services.TryAddScoped<ConsoleEmailSender>();
        services.TryAddScoped<IEmailSender>(serviceProvider =>
        {
            var emailOptions = serviceProvider.GetRequiredService<IOptions<EmailOptions>>().Value;
            return string.Equals(emailOptions.Provider, EmailOptions.SmtpProvider, StringComparison.OrdinalIgnoreCase)
                ? serviceProvider.GetRequiredService<SmtpEmailSender>()
                : serviceProvider.GetRequiredService<ConsoleEmailSender>();
        });

        services.ConfigureOptions<JwtBearerOptionsSetup>();

        services
            .AddAuthentication(options =>
            {
                options.DefaultScheme = AuthorizationPolicies.PolicySchemeName;
                options.DefaultAuthenticateScheme = AuthorizationPolicies.PolicySchemeName;
                options.DefaultChallengeScheme = AuthorizationPolicies.PolicySchemeName;
            })
            .AddPolicyScheme(
                AuthorizationPolicies.PolicySchemeName,
                "JWT Bearer (with strict Development/Testing fallback when explicitly enabled)",
                options =>
                {
                    options.ForwardDefaultSelector = httpContext =>
                    {
                        if (httpContext.Request.Headers.ContainsKey("Authorization"))
                        {
                            return JwtBearerDefaults.AuthenticationScheme;
                        }

                        var hostEnvironment = httpContext.RequestServices.GetRequiredService<IHostEnvironment>();
                        var config = httpContext.RequestServices.GetRequiredService<IConfiguration>();
                        var allowDevIdentity =
                            (hostEnvironment.IsDevelopment() || hostEnvironment.IsEnvironment("Testing")) &&
                            config.GetValue<bool>(DevelopmentCurrentUserContext.DevIdentityEnabledConfigKey);

                        if (allowDevIdentity &&
                            httpContext.Request.Headers.ContainsKey(DevelopmentCurrentUserContext.DevUserIdHeaderName))
                        {
                            return DevIdentityAuthenticationHandler.SchemeName;
                        }

                        return JwtBearerDefaults.AuthenticationScheme;
                    };
                })
            .AddJwtBearer()
            .AddScheme<AuthenticationSchemeOptions, DevIdentityAuthenticationHandler>(
                DevIdentityAuthenticationHandler.SchemeName,
                _ => { });

        services.AddAuthorization(options =>
        {
            options.AddPolicy(AuthorizationPolicies.VerifiedUser, policy =>
            {
                policy.RequireAuthenticatedUser();
                policy.RequireClaim(TokenService.EmailVerifiedClaimType, "true");
            });

            options.AddPolicy(AuthorizationPolicies.AdminOnly, policy =>
            {
                policy.RequireAuthenticatedUser();
                policy.RequireRole(UserRole.Admin.ToString());
            });

            options.AddPolicy(AuthorizationPolicies.StudentOrAdmin, policy =>
            {
                policy.RequireAuthenticatedUser();
                policy.RequireRole(UserRole.Student.ToString(), UserRole.Admin.ToString());
            });
        });

        return services;
    }

    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<StorageOptions>, StorageOptionsValidator>());
        services.AddOptions<StorageOptions>()
            .BindConfiguration(StorageOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<SignalRRateLimitOptions>, SignalRRateLimitOptionsValidator>());
        services.AddOptions<SignalRRateLimitOptions>()
            .BindConfiguration(SignalRRateLimitOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<ExpoPushOptions>, ExpoPushOptionsValidator>());
        services.AddOptions<ExpoPushOptions>()
            .BindConfiguration(ExpoPushOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<NotificationDeliveryOptions>, NotificationDeliveryOptionsValidator>());
        services.AddOptions<NotificationDeliveryOptions>()
            .BindConfiguration(NotificationDeliveryOptions.SectionName)
            .ValidateOnStart();

        services.TryAddEnumerable(ServiceDescriptor.Singleton<IValidateOptions<RetentionOptions>, RetentionOptionsValidator>());
        services.AddOptions<RetentionOptions>()
            .BindConfiguration(RetentionOptions.SectionName)
            .ValidateOnStart();

        services.TryAddSingleton<ISignalRRateLimiter, SignalRRateLimiter>();
        services.TryAddSingleton<BlobServiceClient>(serviceProvider =>
        {
            var storageOptions = serviceProvider.GetRequiredService<IOptions<StorageOptions>>().Value;
            if (string.IsNullOrWhiteSpace(storageOptions.AzureBlobConnectionString))
            {
                throw new InvalidOperationException(
                    "Storage:AzureBlobConnectionString must be configured when using AzureBlob storage.");
            }

            return new BlobServiceClient(storageOptions.AzureBlobConnectionString);
        });
        services.TryAddSingleton<LocalFileStorageService>();
        services.TryAddSingleton<AzureBlobStorageService>();
        services.TryAddSingleton<IFileStorageService>(serviceProvider =>
        {
            var storageOptions = serviceProvider.GetRequiredService<IOptions<StorageOptions>>().Value;

            if (string.Equals(storageOptions.Provider, StorageOptions.AzureBlobProvider, StringComparison.OrdinalIgnoreCase))
            {
                return serviceProvider.GetRequiredService<AzureBlobStorageService>();
            }

            if (string.Equals(storageOptions.Provider, StorageOptions.LocalProvider, StringComparison.OrdinalIgnoreCase))
            {
                return serviceProvider.GetRequiredService<LocalFileStorageService>();
            }

            throw new InvalidOperationException(
                $"Storage:Provider '{storageOptions.Provider}' is not supported.");
        });
        services.TryAddSingleton<INotificationWorkSignal, NotificationWorkSignal>();
        services.TryAddSingleton<NotificationFanoutProcessor>();
        services.TryAddSingleton<PushOutboxProcessor>();
        services.TryAddSingleton<MediaDeletionProcessor>();
        services.TryAddSingleton<OtpCleanupProcessor>();
        services.TryAddSingleton<RetentionCleanupProcessor>();
        services.TryAddScoped<IChatRealtimeNotifier, SignalRChatRealtimeNotifier>();
        services.TryAddScoped<INotificationRealtimeNotifier, SignalRNotificationRealtimeNotifier>();

        services.AddHttpClient<IExpoPushClient, ExpoPushClient>((serviceProvider, client) =>
        {
            var expoOptions = serviceProvider.GetRequiredService<IOptions<ExpoPushOptions>>().Value;
            client.BaseAddress = new Uri(expoOptions.BaseUrl.TrimEnd('/') + "/");
            client.Timeout = TimeSpan.FromSeconds(expoOptions.TimeoutSeconds);
            client.DefaultRequestHeaders.Accept.ParseAdd("application/json");
        });

        services.AddScoped<ICurrentUserContext, JwtCurrentUserContext>();
        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserService, UserService>();
        services.AddScoped<IReportService, ReportService>();
        services.AddScoped<IListingService, ListingService>();
        services.AddScoped<IListingImageService, ListingImageService>();
        services.AddScoped<IFavoriteService, FavoriteService>();
        services.AddScoped<IBorrowService, BorrowService>();
        services.AddScoped<IMessagingService, MessagingService>();
        services.AddScoped<INotificationService, NotificationService>();
        services.AddScoped<INotificationDispatcher, NotificationDispatcher>();
        services.AddScoped<IPushTokenService, PushTokenService>();
        services.AddScoped<INotificationPreferenceService, NotificationPreferenceService>();

        services.AddHostedService<NotificationDeliveryWorker>();
        services.AddHostedService<OtpCleanupWorker>();
        services.AddHostedService<RetentionCleanupWorker>();

        return services;
    }

    public static IServiceCollection AddDatabase(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.AddDbContext<ApplicationDbContext>((serviceProvider, options) =>
        {
            var effectiveConfiguration = serviceProvider.GetService<IConfiguration>() ?? configuration;
            var rawConnectionString = effectiveConfiguration.GetConnectionString("DefaultConnection");
            var connectionString = PostgresConnectionStringNormalizer.Normalize(rawConnectionString);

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
        GetConfiguredTrustedProxies(configuration).Count > 0 ||
        GetConfiguredTrustedNetworks(configuration).Count > 0;

    private static bool IsAllowedProductionCorsOrigin(string origin)
    {
        if (!Uri.TryCreate(origin, UriKind.Absolute, out var uri))
        {
            return false;
        }

        return string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase) &&
               !uri.IsLoopback;
    }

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

    private static List<System.Net.IPNetwork> GetConfiguredTrustedNetworks(IConfiguration configuration)
    {
        var result = new List<System.Net.IPNetwork>();
        var configuredNetworks = configuration.GetSection(KnownNetworksConfigKey).Get<string[]>();
        if (configuredNetworks is { Length: > 0 })
        {
            foreach (var entry in configuredNetworks)
            {
                if (System.Net.IPNetwork.TryParse(entry?.Trim(), out var network) &&
                    network.PrefixLength > 0)
                {
                    result.Add(network);
                }
            }
        }

        return result;
    }

    private static string ResolveRateLimitPartitionKey(HttpContext httpContext)
    {
        // Use authenticated, framework-validated JWT principal claims when present.
        // Never allow Development-only X-Dev-User-Id headers to bypass IP rate limiting.
        if (httpContext.User.Identity?.IsAuthenticated == true &&
            !string.Equals(
                httpContext.User.Identity.AuthenticationType,
                DevIdentityAuthenticationHandler.SchemeName,
                StringComparison.Ordinal))
        {
            var authenticatedUserId =
                httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                httpContext.User.FindFirstValue("sub");

            if (!string.IsNullOrWhiteSpace(authenticatedUserId))
            {
                return $"auth:{authenticatedUserId.Trim()}";
            }
        }

        return ResolveIpRateLimitKey(httpContext);
    }

    private static string ResolveIpRateLimitKey(HttpContext httpContext) =>
        $"ip:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}";
}
