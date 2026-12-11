using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using IUShare.API.Data;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;

namespace IUShare.Tests.Infrastructure;

public sealed class PostgresTestFixture : IAsyncLifetime
{
    private const string ApiUserSecretsId = "a5655ff7-f55f-48a4-8571-36f0c74478f3";

    private string _adminConnectionString = string.Empty;
    private string _testDatabaseName = string.Empty;
    private string _testStorageRoot = string.Empty;

    public string TestConnectionString { get; private set; } = string.Empty;

    public IUShareWebApplicationFactory Factory { get; private set; } = null!;

    public FakeEmailSender EmailSender { get; } = new();

    public static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    public async Task InitializeAsync()
    {
        var baseConnectionString = ResolveBaseConnectionString();
        var baseBuilder = new NpgsqlConnectionStringBuilder(baseConnectionString);

        _testDatabaseName = $"iushare_test_{Guid.NewGuid():N}"[..25];

        if (string.Equals(_testDatabaseName, "iushare_dev", StringComparison.OrdinalIgnoreCase) ||
            !_testDatabaseName.StartsWith("iushare_test_", StringComparison.Ordinal))
        {
            throw new InvalidOperationException("Refusing to run tests against a non-test database.");
        }

        var adminBuilder = new NpgsqlConnectionStringBuilder(baseBuilder.ConnectionString)
        {
            Database = "postgres"
        };
        _adminConnectionString = adminBuilder.ConnectionString;

        var testBuilder = new NpgsqlConnectionStringBuilder(baseBuilder.ConnectionString)
        {
            Database = _testDatabaseName
        };
        TestConnectionString = testBuilder.ConnectionString;

        await using (var adminConn = new NpgsqlConnection(_adminConnectionString))
        {
            await adminConn.OpenAsync();
            await using var createCmd = new NpgsqlCommand($"CREATE DATABASE \"{_testDatabaseName}\";", adminConn);
            await createCmd.ExecuteNonQueryAsync();
        }

        try
        {
            _testStorageRoot = Path.Combine(Path.GetTempPath(), $"iushare_storage_{Guid.NewGuid():N}");
            Directory.CreateDirectory(_testStorageRoot);

            Factory = new IUShareWebApplicationFactory(
                TestConnectionString,
                "Testing",
                devIdentityEnabled: true,
                extraConfigOverrides: new Dictionary<string, string?>
                {
                    ["AuthSecurity:RegisterRateLimitPermits"] = "1000",
                    ["AuthSecurity:LoginRateLimitPermits"] = "1000",
                    ["AuthSecurity:OtpRateLimitPermits"] = "1000",
                    ["AuthSecurity:RefreshRateLimitPermits"] = "1000",
                    ["Storage:LocalRootPath"] = _testStorageRoot,
                    ["NotificationDelivery:WorkerEnabled"] = "false",
                    ["ExpoPush:Enabled"] = "false"
                },
                fakeEmailSender: EmailSender);

            using var scope = Factory.Services.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await dbContext.Database.MigrateAsync();
        }
        catch
        {
            // xUnit skips DisposeAsync when InitializeAsync throws; clean up the temporary DB immediately.
            await DropTestDatabaseAsync();
            throw;
        }
    }

    public Task DisposeAsync() => DropTestDatabaseAsync();

    private async Task DropTestDatabaseAsync()
    {
        if (Factory is not null)
        {
            await Factory.DisposeAsync();
            Factory = null!;
        }

        if (!string.IsNullOrWhiteSpace(_testStorageRoot) && Directory.Exists(_testStorageRoot))
        {
            try
            {
                Directory.Delete(_testStorageRoot, recursive: true);
            }
            catch
            {
                // Ignore temp storage cleanup contention.
            }
            _testStorageRoot = string.Empty;
        }

        NpgsqlConnection.ClearAllPools();

        var databaseToDrop = _testDatabaseName;
        if (string.IsNullOrWhiteSpace(_adminConnectionString) ||
            string.IsNullOrWhiteSpace(databaseToDrop) ||
            !databaseToDrop.StartsWith("iushare_test_", StringComparison.Ordinal))
        {
            return;
        }

        _testDatabaseName = string.Empty;

        await using var adminConn = new NpgsqlConnection(_adminConnectionString);
        await adminConn.OpenAsync();

        await using (var terminateCmd = new NpgsqlCommand(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = @db AND pid <> pg_backend_pid();",
            adminConn))
        {
            terminateCmd.Parameters.AddWithValue("db", databaseToDrop);
            await terminateCmd.ExecuteNonQueryAsync();
        }

        await using var dropCmd = new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{databaseToDrop}\";", adminConn);
        await dropCmd.ExecuteNonQueryAsync();
    }

    public HttpClient CreateClient(Guid? devUserId = null)
    {
        var client = Factory.CreateClient();
        if (devUserId.HasValue)
        {
            client.DefaultRequestHeaders.Add(
                DevelopmentCurrentUserContext.DevUserIdHeaderName,
                devUserId.Value.ToString());
        }

        return client;
    }

    public HttpClient CreateAuthenticatedClient(string accessToken)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    public IUShareWebApplicationFactory CreateFactoryForEnvironment(
        string environmentName,
        bool? devIdentityEnabled = null,
        IReadOnlyDictionary<string, string?>? extraConfigOverrides = null,
        FakeEmailSender? fakeEmailSender = null,
        TimeProvider? timeProvider = null,
        Action<IServiceCollection>? configureTestServices = null) =>
        new(TestConnectionString, environmentName, devIdentityEnabled, extraConfigOverrides, fakeEmailSender, timeProvider, configureTestServices);

    public async Task<User> SeedUserAsync(
        string fullName,
        string? faculty = "İktisat Fakültesi",
        bool isActive = true,
        UserRole role = UserRole.Student)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var uniqueTag = Guid.NewGuid().ToString("N")[..10];
        var user = new User
        {
            Email = $"student_{uniqueTag}@ogr.iu.edu.tr",
            FullName = fullName,
            University = "İstanbul Üniversitesi",
            Faculty = faculty,
            Department = "Yönetim Bilişim Sistemleri",
            Grade = "3. Sınıf",
            Role = role,
            IsVerifiedStudent = true,
            IsActive = isActive
        };

        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    public async Task<T> ExecuteDbAsync<T>(Func<ApplicationDbContext, Task<T>> action)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        return await action(db);
    }

    public async Task ExecuteDbAsync(Func<ApplicationDbContext, Task> action)
    {
        using var scope = Factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await action(db);
    }

    private static string ResolveBaseConnectionString()
    {
        var fromEnv = Environment.GetEnvironmentVariable("IUSHARE_TEST_CONNECTION");
        if (!string.IsNullOrWhiteSpace(fromEnv))
        {
            return fromEnv;
        }

        var config = new ConfigurationBuilder()
            .AddUserSecrets(ApiUserSecretsId)
            .AddEnvironmentVariables()
            .Build();

        var conn = config.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(conn))
        {
            throw new InvalidOperationException(
                "No PostgreSQL connection found for tests. Set IUSHARE_TEST_CONNECTION or IUShare.API User Secrets.");
        }

        return conn;
    }
}

public sealed class IUShareWebApplicationFactory(
    string connectionString,
    string environmentName,
    bool? devIdentityEnabled = null,
    IReadOnlyDictionary<string, string?>? extraConfigOverrides = null,
    FakeEmailSender? fakeEmailSender = null,
    TimeProvider? timeProvider = null,
    Action<IServiceCollection>? configureTestServices = null) : WebApplicationFactory<Program>
{
    private static readonly string EphemeralTestJwtSigningKey =
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));

    private static readonly string EphemeralTestOtpPepper =
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(environmentName);
        builder.UseSetting("ConnectionStrings:DefaultConnection", connectionString);

        var configOverrides = new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = connectionString,
            ["Jwt:Issuer"] = "IUShare.API.Tests",
            ["Jwt:Audience"] = "IUShare.Mobile.Tests",
            ["Jwt:SigningKey"] = EphemeralTestJwtSigningKey,
            ["AuthSecurity:OtpPepper"] = EphemeralTestOtpPepper
        };

        var isDevOrTest =
            string.Equals(environmentName, "Development", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(environmentName, "Testing", StringComparison.OrdinalIgnoreCase);

        if (!isDevOrTest)
        {
            configOverrides["Email:Provider"] = "Smtp";
            configOverrides["Email:FromAddress"] = "noreply@iushare.edu.tr";
            configOverrides["Email:SmtpHost"] = "smtp.iushare.edu.tr";
            configOverrides["Email:SmtpPort"] = "587";
            configOverrides["Email:SecurityMode"] = "StartTls";
            configOverrides["Storage:Provider"] = "AzureBlob";
            configOverrides["Storage:ContainerName"] = "vefalas-media-tests";
            configOverrides["Storage:AzureBlobConnectionString"] =
                "DefaultEndpointsProtocol=https;AccountName=testaccount;AccountKey=dGVzdGtleXRlc3RrZXl0ZXN0a2V5dGVzdGtleXRlc3RrZXk=;EndpointSuffix=core.windows.net";
        }

        if (devIdentityEnabled.HasValue)
        {
            var flag = devIdentityEnabled.Value ? "true" : "false";
            builder.UseSetting(DevelopmentCurrentUserContext.DevIdentityEnabledConfigKey, flag);
            configOverrides[DevelopmentCurrentUserContext.DevIdentityEnabledConfigKey] = flag;
        }

        if (extraConfigOverrides is not null)
        {
            foreach (var (key, value) in extraConfigOverrides)
            {
                configOverrides[key] = value;
            }
        }

        builder.ConfigureAppConfiguration((_, configBuilder) =>
        {
            configBuilder.AddInMemoryCollection(configOverrides);
        });

        if (fakeEmailSender is not null || timeProvider is not null || configureTestServices is not null)
        {
            builder.ConfigureServices(services =>
            {
                if (fakeEmailSender is not null)
                {
                    services.RemoveAll<IEmailSender>();
                    services.AddSingleton<IEmailSender>(fakeEmailSender);
                }

                if (timeProvider is not null)
                {
                    services.RemoveAll<TimeProvider>();
                    services.AddSingleton(timeProvider);
                }

                configureTestServices?.Invoke(services);
            });
        }
    }
}

[CollectionDefinition(Name)]
public sealed class PostgresTestCollection : ICollectionFixture<PostgresTestFixture>
{
    public const string Name = "PostgresIntegrationTests";
}
