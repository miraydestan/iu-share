using System.Net;
using System.Net.Http.Json;
using IUShare.API.DTOs.Auth;
using IUShare.API.Extensions;
using IUShare.API.Options;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class ProductionSecurityHardeningTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task Cors_ProductionWithoutAllowedOrigins_RejectsLocalhostOrigins()
    {
        await using var factory = fixture.CreateFactoryForEnvironment("Production");
        using var client = factory.CreateClient();

        foreach (var localhostOrigin in new[] { "http://localhost:8081", "http://localhost:19006" })
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, "/api/health");
            req.Headers.Add("Origin", localhostOrigin);
            using var resp = await client.SendAsync(req);

            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
            Assert.False(resp.Headers.Contains("Access-Control-Allow-Origin"));
        }
    }

    [Fact]
    public async Task Cors_ProductionWithMixedOrigins_AllowsHttpsAndRejectsLocalhostOrHttp()
    {
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Cors:AllowedOrigins:0"] = "http://localhost:8081",
                ["Cors:AllowedOrigins:1"] = "http://vefalas.app",
                ["Cors:AllowedOrigins:2"] = "https://vefalas.app"
            });

        using var client = factory.CreateClient();

        using (var localhostReq = new HttpRequestMessage(HttpMethod.Get, "/api/health"))
        {
            localhostReq.Headers.Add("Origin", "http://localhost:8081");
            using var resp = await client.SendAsync(localhostReq);
            Assert.False(resp.Headers.Contains("Access-Control-Allow-Origin"));
        }

        using (var httpReq = new HttpRequestMessage(HttpMethod.Get, "/api/health"))
        {
            httpReq.Headers.Add("Origin", "http://vefalas.app");
            using var resp = await client.SendAsync(httpReq);
            Assert.False(resp.Headers.Contains("Access-Control-Allow-Origin"));
        }

        using (var httpsReq = new HttpRequestMessage(HttpMethod.Get, "/api/health"))
        {
            httpsReq.Headers.Add("Origin", "https://vefalas.app");
            using var resp = await client.SendAsync(httpsReq);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
            Assert.Equal("https://vefalas.app", resp.Headers.GetValues("Access-Control-Allow-Origin").Single());
        }

        using (var preflightReq = new HttpRequestMessage(HttpMethod.Options, "/api/health"))
        {
            preflightReq.Headers.Add("Origin", "https://vefalas.app");
            preflightReq.Headers.Add("Access-Control-Request-Method", "GET");
            using var resp = await client.SendAsync(preflightReq);
            Assert.Equal(HttpStatusCode.NoContent, resp.StatusCode);
            Assert.Equal("https://vefalas.app", resp.Headers.GetValues("Access-Control-Allow-Origin").Single());
            Assert.Equal("true", resp.Headers.GetValues("Access-Control-Allow-Credentials").Single());
        }
    }

    [Fact]
    public async Task Cors_DevelopmentDefault_PreservesLocalhostOrigins()
    {
        await using var factory = fixture.CreateFactoryForEnvironment("Development");
        using var client = factory.CreateClient();

        using var req = new HttpRequestMessage(HttpMethod.Get, "/api/health");
        req.Headers.Add("Origin", "http://localhost:8081");
        using var resp = await client.SendAsync(req);

        Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        Assert.Equal("http://localhost:8081", resp.Headers.GetValues("Access-Control-Allow-Origin").Single());
    }

    [Fact]
    public async Task ForwardedHeaders_KnownNetworksCidr_PartitionsRateLimitByRealClientIpAndBlocksUntrustedSpoofing()
    {
        const string trustedSubnet = "10.240.0.0/16";
        const string trustedProxy1 = "10.240.1.5";
        const string trustedProxy2 = "10.240.2.8";
        const string untrustedDirectIp = "203.0.113.77";

        await using var factory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["ReverseProxy:KnownNetworks:0"] = trustedSubnet
            },
            configureTestServices: services =>
            {
                services.AddSingleton<IStartupFilter, TestRemoteIpStartupFilter>();
            });

        using var client = factory.CreateClient();

        // 1. Client A (198.51.100.10) behind rotating proxies inside trusted CIDR shares one bucket -> 11th hits 429
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add(TestRemoteIpStartupFilter.HeaderName, i % 2 == 0 ? trustedProxy1 : trustedProxy2);
            req.Headers.Add("X-Forwarded-For", "198.51.100.10");
            req.Headers.Add("X-Forwarded-Proto", "https");
            using var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var clientA11 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            clientA11.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxy2);
            clientA11.Headers.Add("X-Forwarded-For", "198.51.100.10");
            clientA11.Headers.Add("X-Forwarded-Proto", "https");
            using var resp = await client.SendAsync(clientA11);
            Assert.Equal(HttpStatusCode.TooManyRequests, resp.StatusCode);
        }

        // 2. Client B (198.51.100.11) behind same trusted CIDR gets its own bucket -> NOT throttled (400)
        using (var clientB = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            clientB.Headers.Add(TestRemoteIpStartupFilter.HeaderName, trustedProxy1);
            clientB.Headers.Add("X-Forwarded-For", "198.51.100.11");
            clientB.Headers.Add("X-Forwarded-Proto", "https");
            using var resp = await client.SendAsync(clientB);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        // 3. Untrusted direct client outside CIDR cannot spoof X-Forwarded-For -> 11th hits 429
        for (var i = 1; i <= 10; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
            {
                Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
            };
            req.Headers.Add(TestRemoteIpStartupFilter.HeaderName, untrustedDirectIp);
            req.Headers.Add("X-Forwarded-For", $"198.51.100.{50 + i}");
            using var resp = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
        }

        using (var untrusted11 = new HttpRequestMessage(HttpMethod.Post, "/api/auth/verify-email")
        {
            Content = JsonContent.Create(new VerifyEmailRequest("invalid", "123"))
        })
        {
            untrusted11.Headers.Add(TestRemoteIpStartupFilter.HeaderName, untrustedDirectIp);
            untrusted11.Headers.Add("X-Forwarded-For", "198.51.100.99");
            using var resp = await client.SendAsync(untrusted11);
            Assert.Equal(HttpStatusCode.TooManyRequests, resp.StatusCode);
        }
    }

    [Fact]
    public void ForwardedHeaders_RejectsWildcardZeroPrefixCidr()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ReverseProxy:KnownNetworks:0"] = "0.0.0.0/0",
                ["ReverseProxy:KnownNetworks:1"] = "::/0"
            })
            .Build();

        Assert.False(ServiceCollectionExtensions.HasConfiguredTrustedProxies(config));
    }

    [Fact]
    public async Task ProductionEnvironment_RejectsLocalStorageProviderOnStartup()
    {
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Production",
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["Storage:Provider"] = StorageOptions.LocalProvider,
                ["Storage:LocalRootPath"] = "storage"
            });

        var ex = Assert.Throws<OptionsValidationException>(() => factory.CreateClient());
        Assert.Contains("Storage:Provider", ex.Message, StringComparison.Ordinal);
    }

    private sealed class TestRemoteIpStartupFilter : IStartupFilter
    {
        public const string HeaderName = "X-Test-Remote-Ip";

        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next)
        {
            return app =>
            {
                app.Use(async (context, nextMiddleware) =>
                {
                    if (context.Request.Headers.TryGetValue(HeaderName, out var ipValues) &&
                        IPAddress.TryParse(ipValues.ToString(), out var parsedIp))
                    {
                        context.Connection.RemoteIpAddress = parsedIp;
                    }

                    await nextMiddleware();
                });

                next(app);
            };
        }
    }
}
