using IUShare.API.Data;
using IUShare.API.Extensions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;

namespace IUShare.Tests;

public sealed class PostgresConnectionStringNormalizerTests
{
    [Fact]
    public void Normalize_PreservesStandardNpgsqlConnectionString()
    {
        const string standard = "Host=localhost;Port=5432;Database=iushare_dev;Username=postgres;Password=secret";
        var normalized = PostgresConnectionStringNormalizer.Normalize(standard);

        Assert.Equal(standard, normalized);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void Normalize_ReturnsNullOrWhitespaceUnchanged(string? input)
    {
        Assert.Equal(input, PostgresConnectionStringNormalizer.Normalize(input));
    }

    [Fact]
    public void Normalize_ConvertsNeonUriWithSslAndChannelBinding()
    {
        const string neonUri =
            "postgresql://neondb_owner:dummy_pass@ep-cool-river-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";

        var normalized = PostgresConnectionStringNormalizer.Normalize(neonUri);
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        Assert.Equal("ep-cool-river-123456.eu-central-1.aws.neon.tech", builder.Host);
        Assert.Equal(5432, builder.Port);
        Assert.Equal("neondb", builder.Database);
        Assert.Equal("neondb_owner", builder.Username);
        Assert.Equal("dummy_pass", builder.Password);
        Assert.Equal(SslMode.Require, builder.SslMode);
        Assert.Equal(ChannelBinding.Require, builder.ChannelBinding);
    }

    [Fact]
    public void Normalize_DecodesSpecialCharactersAndPreservesPlusSignInPassword()
    {
        const string encodedUri =
            "postgres://user%40domain:p%40ss%3Aword%2F1%2B2%253+lit@db.example.com:5433/app_db";

        var normalized = PostgresConnectionStringNormalizer.Normalize(encodedUri);
        var builder = new NpgsqlConnectionStringBuilder(normalized);

        Assert.Equal("db.example.com", builder.Host);
        Assert.Equal(5433, builder.Port);
        Assert.Equal("app_db", builder.Database);
        Assert.Equal("user@domain", builder.Username);
        Assert.Equal("p@ss:word/1+2%3+lit", builder.Password);
        Assert.Equal(SslMode.Require, builder.SslMode);
    }

    [Fact]
    public void Normalize_InvalidUriOrMissingDatabase_ThrowsWithoutLeakingSecret()
    {
        const string secretPassword = "SuperSecretPassword123!";
        var missingDbUri = $"postgresql://user:{secretPassword}@ep-host.neon.tech/";

        var ex = Assert.Throws<InvalidOperationException>(
            () => PostgresConnectionStringNormalizer.Normalize(missingDbUri));
        Assert.DoesNotContain(secretPassword, ex.Message, StringComparison.Ordinal);

        var badUri = $"postgresql://:invalid@{secretPassword}";
        var ex2 = Assert.Throws<InvalidOperationException>(
            () => PostgresConnectionStringNormalizer.Normalize(badUri));
        Assert.DoesNotContain(secretPassword, ex2.Message, StringComparison.Ordinal);
    }

    [Fact]
    public void AddDatabase_AcceptsNeonUriAndConfiguresApplicationDbContext()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] =
                    "postgresql://neondb_owner:dummy_pass@ep-test.neon.tech/neondb?sslmode=require"
            })
            .Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(config);
        services.AddDatabase(config);

        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();

        var connString = dbContext.Database.GetConnectionString();
        Assert.NotNull(connString);
        var builder = new NpgsqlConnectionStringBuilder(connString);
        Assert.Equal("ep-test.neon.tech", builder.Host);
        Assert.Equal("neondb", builder.Database);
        Assert.Equal(SslMode.Require, builder.SslMode);
    }
}
