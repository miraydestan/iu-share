using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Notifications;
using IUShare.API.DTOs.Users;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Implementations;
using IUShare.Tests.Infrastructure;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class NotificationAndSecurityTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task Notifications_EnforcesStrictOwnershipForReadAndDelete()
    {
        var userA = await fixture.SeedUserAsync("Notification Owner");
        var userB = await fixture.SeedUserAsync("Notification Outsider");

        var notification = await fixture.ExecuteDbAsync(async db =>
        {
            var n = new Notification
            {
                UserId = userA.Id,
                Type = NotificationType.System,
                Title = "Welcome",
                Body = "Welcome to IUShare"
            };
            db.Notifications.Add(n);
            await db.SaveChangesAsync();
            return n;
        });

        using var clientA = fixture.CreateClient(userA.Id);
        using var clientB = fixture.CreateClient(userB.Id);

        // User B cannot mark-read or delete User A's notification -> 403
        Assert.Equal(HttpStatusCode.Forbidden, (await clientB.PatchAsync($"/api/notifications/{notification.Id}/read", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await clientB.DeleteAsync($"/api/notifications/{notification.Id}")).StatusCode);

        // User A sees unread count = 1, marks read, unread becomes 0, then deletes
        var unreadBefore = await clientA.GetFromJsonAsync<NotificationUnreadCountDto>("/api/notifications/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(1, unreadBefore!.UnreadCount);

        var markResp = await clientA.PatchAsync($"/api/notifications/{notification.Id}/read", null);
        Assert.Equal(HttpStatusCode.OK, markResp.StatusCode);

        var unreadAfter = await clientA.GetFromJsonAsync<NotificationUnreadCountDto>("/api/notifications/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(0, unreadAfter!.UnreadCount);

        var deleteResp = await clientA.DeleteAsync($"/api/notifications/{notification.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);
    }

    [Fact]
    public async Task UsersProfile_NeverExposesPasswordHashAndUpdatesOnlyAllowedFields()
    {
        var user = await fixture.SeedUserAsync("Profile Student", faculty: "İktisat Fakültesi");
        using var authClient = fixture.CreateClient(user.Id);
        using var publicClient = fixture.CreateClient();

        // Public profile excludes email & passwordHash
        var publicRaw = await publicClient.GetStringAsync($"/api/users/{user.Id}");
        Assert.DoesNotContain("passwordHash", publicRaw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(user.Email, publicRaw, StringComparison.OrdinalIgnoreCase);

        // Current profile excludes passwordHash
        var meRaw = await authClient.GetStringAsync("/api/users/me");
        Assert.DoesNotContain("passwordHash", meRaw, StringComparison.OrdinalIgnoreCase);

        // Update allowed fields
        var updateResp = await authClient.PutAsJsonAsync("/api/users/me", new UpdateUserProfileRequest(
            FullName: "Updated Student",
            Faculty: "İşletme Fakültesi",
            Department: "İşletme",
            Grade: "4. Sınıf",
            AvatarUrl: "https://cdn.example.com/avatar.png"));
        Assert.Equal(HttpStatusCode.OK, updateResp.StatusCode);

        var updated = (await updateResp.Content.ReadFromJsonAsync<UserProfileDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal("Updated Student", updated.FullName);
        Assert.Equal("İşletme Fakültesi", updated.Faculty);
        Assert.Equal(user.Email, updated.Email);
        Assert.Equal(UserRole.Student, updated.Role);
    }

    [Fact]
    public async Task ProductionEnvironment_DisablesTemporaryDevIdentityHeaderEvenWhenConfigFlagIsTrue()
    {
        var user = await fixture.SeedUserAsync("Prod Test User");
        await using var prodFactory = fixture.CreateFactoryForEnvironment("Production", devIdentityEnabled: true);
        using var prodClient = prodFactory.CreateClient();
        prodClient.DefaultRequestHeaders.Add(
            DevelopmentCurrentUserContext.DevUserIdHeaderName,
            user.Id.ToString());

        var resp = await prodClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Should Fail", "Dev header disabled in prod", ListingCategory.Other, ListingType.Sale,
            ListingCondition.New, 50m, "TRY", false, null, null, null, "Beyazıt"));

        Assert.Equal(HttpStatusCode.Unauthorized, resp.StatusCode);
    }

    [Fact]
    public async Task DevelopmentEnvironment_RequiresExplicitDevIdentityEnabledFlag()
    {
        var user = await fixture.SeedUserAsync("Dev Flag Test User");

        // Disabled flag in Development must reject X-Dev-User-Id with 401
        await using var disabledDevFactory = fixture.CreateFactoryForEnvironment("Development", devIdentityEnabled: false);
        using var disabledClient = disabledDevFactory.CreateClient();
        disabledClient.DefaultRequestHeaders.Add(
            DevelopmentCurrentUserContext.DevUserIdHeaderName,
            user.Id.ToString());

        var disabledResp = await disabledClient.GetAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.Unauthorized, disabledResp.StatusCode);

        // Explicitly enabled flag in Development allows X-Dev-User-Id
        await using var enabledDevFactory = fixture.CreateFactoryForEnvironment("Development", devIdentityEnabled: true);
        using var enabledClient = enabledDevFactory.CreateClient();
        enabledClient.DefaultRequestHeaders.Add(
            DevelopmentCurrentUserContext.DevUserIdHeaderName,
            user.Id.ToString());

        var enabledResp = await enabledClient.GetAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.OK, enabledResp.StatusCode);
    }

    [Fact]
    public async Task DevelopmentEnvironment_ExposesOpenApiSpecWithAllPhase2Endpoints()
    {
        await using var devFactory = fixture.CreateFactoryForEnvironment("Development");
        using var devClient = devFactory.CreateClient();

        var openApiResp = await devClient.GetAsync("/openapi/v1.json");
        Assert.Equal(HttpStatusCode.OK, openApiResp.StatusCode);

        var json = await openApiResp.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        var paths = doc.RootElement.GetProperty("paths");

        string[] expectedPaths =
        [
            "/api/health",
            "/api/health/db",
            "/api/users/me",
            "/api/users/{id}",
            "/api/listings",
            "/api/listings/{id}",
            "/api/listings/{listingId}/images",
            "/api/favorites",
            "/api/borrow-requests",
            "/api/borrow-requests/{id}/approve",
            "/api/borrow-transactions",
            "/api/borrow-transactions/{id}/handover",
            "/api/borrow-transactions/{id}/resolve-dispute",
            "/api/conversations",
            "/api/conversations/{id}/messages",
            "/api/notifications",
            "/api/notifications/unread-count"
        ];

        foreach (var path in expectedPaths)
        {
            Assert.True(paths.TryGetProperty(path, out _), $"Expected OpenAPI path '{path}' was not found.");
        }

        // Swagger UI also reachable in Development
        var swaggerResp = await devClient.GetAsync("/swagger/index.html");
        Assert.Equal(HttpStatusCode.OK, swaggerResp.StatusCode);

        // Database health endpoint returns 200 OK
        var dbHealthResp = await devClient.GetAsync("/api/health/db");
        Assert.Equal(HttpStatusCode.OK, dbHealthResp.StatusCode);
    }

    [Fact]
    public async Task TestingEnvironment_RejectsDevIdentityHeaderWhenConfigFlagIsFalse()
    {
        var user = await fixture.SeedUserAsync("Testing Flag Disabled User");
        await using var disabledTestingFactory = fixture.CreateFactoryForEnvironment("Testing", devIdentityEnabled: false);
        using var client = disabledTestingFactory.CreateClient();
        client.DefaultRequestHeaders.Add(
            DevelopmentCurrentUserContext.DevUserIdHeaderName,
            user.Id.ToString());

        var resp = await client.GetAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.Unauthorized, resp.StatusCode);
    }

    [Fact]
    public async Task ListingViewsRateLimiter_Returns429AndCannotBeBypassedBySpoofedHeadersInProduction()
    {
        var owner = await fixture.SeedUserAsync("RateLimit Prod Owner");
        using var ownerClient = fixture.CreateClient(owner.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Rate Limited Textbook", "Algorithms textbook", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 180m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Use an isolated Production factory so rate limiter state is independent of other tests.
        await using var prodFactory = fixture.CreateFactoryForEnvironment("Production");
        using var prodClient = prodFactory.CreateClient();

        // Send 60 requests with a brand-new spoofed X-Dev-User-Id, X-Forwarded-For, and custom header every time.
        for (var i = 1; i <= 60; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"/api/listings/{listing.Id}/views");
            req.Headers.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, Guid.NewGuid().ToString());
            req.Headers.Add("X-Forwarded-For", $"198.51.100.{i}");
            req.Headers.Add("X-Custom-Partition", $"spoof-{i}");

            using var resp = await prodClient.SendAsync(req);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        }

        // Request #61 MUST be rejected with 429 RFC 7807 ProblemDetails despite brand-new spoofed headers.
        using var throttledReq = new HttpRequestMessage(HttpMethod.Post, $"/api/listings/{listing.Id}/views");
        throttledReq.Headers.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, Guid.NewGuid().ToString());
        throttledReq.Headers.Add("X-Forwarded-For", "203.0.113.99");
        throttledReq.Headers.Add("X-Custom-Partition", "spoof-61");

        using var throttledResp = await prodClient.SendAsync(throttledReq);
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledResp.StatusCode);
        Assert.Equal("application/problem+json", throttledResp.Content.Headers.ContentType?.MediaType);

        var problemJson = await throttledResp.Content.ReadAsStringAsync();
        using var problemDoc = JsonDocument.Parse(problemJson);
        Assert.Equal(429, problemDoc.RootElement.GetProperty("status").GetInt32());
        Assert.Equal("Too Many Requests", problemDoc.RootElement.GetProperty("title").GetString());
        Assert.True(problemDoc.RootElement.TryGetProperty("traceId", out _));

        // Verify all 60 spoofed Production requests still counted as at most 1 deduplicated anonymous view.
        var finalListing = await ownerClient.GetFromJsonAsync<ListingDetailDto>(
            $"/api/listings/{listing.Id}",
            PostgresTestFixture.JsonOptions);
        Assert.Equal(1, finalListing!.ViewCount);
    }

    [Fact]
    public async Task ListingViewsRateLimiter_CannotBeBypassedByChangingDevUserIdHeaderInTesting()
    {
        var owner = await fixture.SeedUserAsync("RateLimit Test Owner");
        using var ownerClient = fixture.CreateClient(owner.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Rate Limited Notes", "Microeconomics notes", ListingCategory.LectureNotes, ListingType.Sale,
            ListingCondition.New, null, "TRY", true, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Use an isolated Testing factory with DevIdentity enabled; rotating X-Dev-User-Id must NOT bypass rate limit.
        await using var testFactory = fixture.CreateFactoryForEnvironment("Testing", devIdentityEnabled: true);
        using var testClient = testFactory.CreateClient();

        for (var i = 1; i <= 60; i++)
        {
            using var req = new HttpRequestMessage(HttpMethod.Post, $"/api/listings/{listing.Id}/views");
            req.Headers.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, Guid.NewGuid().ToString());
            using var resp = await testClient.SendAsync(req);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);
        }

        using var throttledReq = new HttpRequestMessage(HttpMethod.Post, $"/api/listings/{listing.Id}/views");
        throttledReq.Headers.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, Guid.NewGuid().ToString());
        using var throttledResp = await testClient.SendAsync(throttledReq);
        Assert.Equal(HttpStatusCode.TooManyRequests, throttledResp.StatusCode);
    }
}
