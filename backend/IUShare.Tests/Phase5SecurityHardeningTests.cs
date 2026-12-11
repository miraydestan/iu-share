using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Hubs;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class Phase5SecurityHardeningTests(PostgresTestFixture fixture)
{
    private static readonly byte[] ValidPngBytes =
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
        0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
        0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
        0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41,
        0x54, 0x08, 0xD7, 0x63, 0xF8, 0xCF, 0xC0, 0x00,
        0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xDD, 0x8D,
        0xB0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
        0x44, 0xAE, 0x42, 0x60, 0x82
    ];

    private sealed class MutableTimeProvider(DateTimeOffset initialUtc) : TimeProvider
    {
        private DateTimeOffset _utcNow = initialUtc;

        public override DateTimeOffset GetUtcNow() => _utcNow;

        public void Advance(TimeSpan delta) => _utcNow = _utcNow.Add(delta);
    }

    private async Task<(Guid UserId, string AccessToken)> RegisterVerifyAndLoginAsync(
        IUShareWebApplicationFactory factory,
        FakeEmailSender emailSender,
        string prefix)
    {
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"{prefix}.{tag}@ogr.iu.edu.tr";
        var password = $"IuShare!{tag}9";

        using var anonClient = factory.CreateClient();

        var regResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            $"{prefix} Student",
            email,
            password,
            "Mühendislik Fakültesi",
            "Bilgisayar Mühendisliği",
            "3. Sınıf",
            "1.0",
            "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var regDto = (await regResp.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions))!;

        var otp = emailSender.ExtractLatestSixDigitCode(email);
        Assert.False(string.IsNullOrWhiteSpace(otp));

        var verifyResp = await anonClient.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password, "SecurityTestDevice"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var tokens = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        return (regDto.UserId, tokens.AccessToken);
    }

    private static HttpClient CreateAuthedClient(IUShareWebApplicationFactory factory, string accessToken)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    private static HubConnection BuildWebSocketHubConnection(TestServer server, string accessToken)
    {
        var hubUrl = new Uri(server.BaseAddress, ChatHub.HubRoute);

        return new HubConnectionBuilder()
            .WithUrl(hubUrl, options =>
            {
                options.HttpMessageHandlerFactory = _ => server.CreateHandler();
                options.Transports = HttpTransportType.WebSockets;
                options.SkipNegotiation = true;
                options.AccessTokenProvider = () => Task.FromResult<string?>(accessToken);
                options.WebSocketFactory = async (context, cancellationToken) =>
                {
                    var wsClient = server.CreateWebSocketClient();
                    wsClient.ConfigureRequest = request =>
                    {
                        request.Headers.Authorization = $"Bearer {accessToken}";
                    };
                    return await wsClient.ConnectAsync(context.Uri, cancellationToken);
                };
            })
            .Build();
    }

    private static MultipartFormDataContent CreatePngForm(string fieldName, string fileName = "photo.png")
    {
        var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(ValidPngBytes);
        content.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(content, fieldName, fileName);
        return form;
    }

    private static async Task<ListingDetailDto> CreateListingAsync(HttpClient client, string title)
    {
        var resp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            title,
            "Phase 5.1 security test listing",
            ListingCategory.Electronics,
            ListingType.Sale,
            ListingCondition.Used,
            300m,
            "TRY",
            false,
            null,
            null,
            null,
            "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, resp.StatusCode);
        return (await resp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
    }

    // =========================================================================
    // PRIORITY 1 — CRITICAL #1: StorageKey Security Regression Tests
    // =========================================================================

    [Fact]
    public async Task Critical1_StorageKey_BlocksCrossUserMediaReadAndClientSuppliedKeys()
    {
        var (_, victimToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "skvictim");
        var (_, attackerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "skattacker");

        using var victimClient = CreateAuthedClient(fixture.Factory, victimToken);
        using var attackerClient = CreateAuthedClient(fixture.Factory, attackerToken);
        using var anonClient = fixture.CreateClient();

        // Victim uploads a listing image and archives the listing (private to owner).
        var victimListing = await CreateListingAsync(victimClient, "Victim Private Listing");
        using var victimForm = CreatePngForm("file", "victim.png");
        var victimImgResp = await victimClient.PostAsync($"/api/listings/{victimListing.Id}/images/upload", victimForm);
        Assert.Equal(HttpStatusCode.Created, victimImgResp.StatusCode);
        var victimImg = (await victimImgResp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await victimClient.PatchAsJsonAsync(
            $"/api/listings/{victimListing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Archived))).StatusCode);

        var victimStorageKey = await fixture.ExecuteDbAsync(db =>
            db.ListingImages.Where(li => li.Id == victimImg.Id).Select(li => li.StorageKey).SingleAsync());
        Assert.False(string.IsNullOrWhiteSpace(victimStorageKey));

        // 1. Attacker attempts to bind victim's StorageKey to attacker's active listing -> 400 BadRequest.
        var attackerListing = await CreateListingAsync(attackerClient, "Attacker Active Listing");
        var maliciousAdd = await attackerClient.PostAsJsonAsync(
            $"/api/listings/{attackerListing.Id}/images",
            new AddListingImageRequest(
                "https://cdn.example.com/fake.png",
                victimStorageKey,
                "image/png",
                ValidPngBytes.Length,
                0,
                true));
        Assert.Equal(HttpStatusCode.BadRequest, maliciousAdd.StatusCode);

        // 2. Defense-in-depth: even if a DB row in attackerListing referenced victim's StorageKey,
        // MediaController enforces strict listings/{listingId:N}/ scope and refuses with 404.
        var tamperedImageId = Guid.CreateVersion7();
        await fixture.ExecuteDbAsync(async db =>
        {
            db.ListingImages.Add(new ListingImage
            {
                Id = tamperedImageId,
                ListingId = attackerListing.Id,
                ImageUrl = $"/api/media/listings/{tamperedImageId}",
                StorageKey = victimStorageKey,
                ContentType = "image/png",
                FileSizeBytes = ValidPngBytes.Length,
                DisplayOrder = 0,
                IsPrimary = true
            });
            await db.SaveChangesAsync();
        });

        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/media/listings/{tamperedImageId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await attackerClient.GetAsync($"/api/media/listings/{tamperedImageId}")).StatusCode);
    }

    [Fact]
    public async Task Critical1_StorageKey_BlocksExposingPrivateChatAttachmentAsListingImage()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "chatown");
        var (_, buyerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "chatbuy");
        var (_, attackerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "chatatk");

        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var buyerClient = CreateAuthedClient(fixture.Factory, buyerToken);
        using var attackerClient = CreateAuthedClient(fixture.Factory, attackerToken);
        using var anonClient = fixture.CreateClient();

        var listing = await CreateListingAsync(ownerClient, "Private Chat Listing");
        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        using var mediaForm = CreatePngForm("files", "secret-receipt.png");
        var sendResp = await buyerClient.PostAsync($"/api/conversations/{conv.Id}/messages/media", mediaForm);
        Assert.Equal(HttpStatusCode.Created, sendResp.StatusCode);
        var msg = (await sendResp.Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.NotNull(msg.Attachments);
        var attId = Assert.Single(msg.Attachments!).Id;

        var chatStorageKey = await fixture.ExecuteDbAsync(db =>
            db.MessageAttachments.Where(a => a.Id == attId).Select(a => a.StorageKey).SingleAsync());
        Assert.StartsWith($"messages/{conv.Id:N}/", chatStorageKey, StringComparison.Ordinal);

        // 1. Attacker tries to register messages/{convId}/... as a listing image -> 400 BadRequest.
        var attackerListing = await CreateListingAsync(attackerClient, "Attacker Listing");
        var spoofResp = await attackerClient.PostAsJsonAsync(
            $"/api/listings/{attackerListing.Id}/images",
            new AddListingImageRequest(
                "https://cdn.example.com/spoof.png",
                chatStorageKey,
                "image/png",
                ValidPngBytes.Length,
                0,
                true));
        Assert.Equal(HttpStatusCode.BadRequest, spoofResp.StatusCode);

        // 2. Defense-in-depth: even if DB row pointed to messages/..., MediaController blocks with 404.
        var tamperedId = Guid.CreateVersion7();
        await fixture.ExecuteDbAsync(async db =>
        {
            db.ListingImages.Add(new ListingImage
            {
                Id = tamperedId,
                ListingId = attackerListing.Id,
                ImageUrl = $"/api/media/listings/{tamperedId}",
                StorageKey = chatStorageKey,
                ContentType = "image/png",
                FileSizeBytes = ValidPngBytes.Length,
                DisplayOrder = 0,
                IsPrimary = true
            });
            await db.SaveChangesAsync();
        });

        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/media/listings/{tamperedId}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await attackerClient.GetAsync($"/api/media/listings/{tamperedId}")).StatusCode);
    }

    [Fact]
    public async Task Critical1_StorageKey_BlocksDeletingAnotherListingOrChatPhysicalFile()
    {
        var (_, victimToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "delvic");
        var (_, attackerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "delatk");

        using var victimClient = CreateAuthedClient(fixture.Factory, victimToken);
        using var attackerClient = CreateAuthedClient(fixture.Factory, attackerToken);
        using var anonClient = fixture.CreateClient();

        var victimListing = await CreateListingAsync(victimClient, "Victim Protected Image");
        using var victimForm = CreatePngForm("file", "protected.png");
        var victimImg = (await (await victimClient.PostAsync($"/api/listings/{victimListing.Id}/images/upload", victimForm))
            .Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;

        var victimStorageKey = await fixture.ExecuteDbAsync(db =>
            db.ListingImages.Where(li => li.Id == victimImg.Id).Select(li => li.StorageKey).SingleAsync());

        // Even if a tampered row existed on attacker's listing pointing to victim's StorageKey,
        // DELETE on attacker's image MUST NOT delete victim's physical file on disk.
        var attackerListing = await CreateListingAsync(attackerClient, "Attacker Delete Probe");
        var tamperedId = Guid.CreateVersion7();
        await fixture.ExecuteDbAsync(async db =>
        {
            db.ListingImages.Add(new ListingImage
            {
                Id = tamperedId,
                ListingId = attackerListing.Id,
                ImageUrl = $"/api/media/listings/{tamperedId}",
                StorageKey = victimStorageKey,
                ContentType = "image/png",
                FileSizeBytes = ValidPngBytes.Length,
                DisplayOrder = 0,
                IsPrimary = true
            });
            await db.SaveChangesAsync();
        });

        var deleteResp = await attackerClient.DeleteAsync($"/api/listings/{attackerListing.Id}/images/{tamperedId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        // Victim's listing image is STILL intact and downloadable!
        var victimFetch = await anonClient.GetAsync(victimImg.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, victimFetch.StatusCode);
        Assert.Equal(ValidPngBytes, await victimFetch.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task Critical1_StorageKey_BlocksPathTraversalAndPreservesValidListingImageFlow()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "travown");
        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var anonClient = fixture.CreateClient();

        var listing = await CreateListingAsync(ownerClient, "Traversal & Valid Image Test");

        string[] maliciousKeys =
        [
            "../appsettings.json",
            "..\\appsettings.json",
            "/etc/passwd",
            $"listings/{listing.Id:N}/../other/file.png",
            $"messages/{listing.Id:N}/photo.png",
            $"listings/{Guid.NewGuid():N}/photo.png",
            $"listings/{listing.Id:N}/nested/photo.png",
            $"listings/{listing.Id:N}/script.exe"
        ];

        using var scope = fixture.Factory.Services.CreateScope();
        var storage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();

        foreach (var badKey in maliciousKeys)
        {
            Assert.False(MediaStoragePaths.IsValidListingStorageKey(listing.Id, badKey));

            var resp = await ownerClient.PostAsJsonAsync(
                $"/api/listings/{listing.Id}/images",
                new AddListingImageRequest("https://cdn.example.com/a.png", badKey, "image/png", 1024, 0, false));
            Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);

            if (badKey.Contains("..") || badKey.StartsWith('/') || badKey.Contains('\\'))
            {
                Assert.Null(await storage.OpenReadAsync(badKey));
            }
        }

        // Valid upload -> readable -> deletable end-to-end
        using var validForm = CreatePngForm("file", "valid-photo.png");
        var uploadResp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", validForm);
        Assert.Equal(HttpStatusCode.Created, uploadResp.StatusCode);
        var uploaded = (await uploadResp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;

        var getResp = await anonClient.GetAsync(uploaded.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, getResp.StatusCode);
        Assert.Equal(ValidPngBytes, await getResp.Content.ReadAsByteArrayAsync());

        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/listings/{listing.Id}/images/{uploaded.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync(uploaded.ImageUrl)).StatusCode);
    }

    // =========================================================================
    // PRIORITY 2 — HIGH #2: SignalR Live WebSocket Token & User State Validation
    // =========================================================================

    [Fact]
    public async Task High2_SignalR_WebSocket_LogoutAllRevokesAlreadyOpenConnection()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "wslogown");
        var (_, buyerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "wslogbuy");

        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var buyerClient = CreateAuthedClient(fixture.Factory, buyerToken);

        var listing = await CreateListingAsync(ownerClient, "WS Logout-All Listing");
        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        await using var buyerHub = BuildWebSocketHubConnection(fixture.Factory.Server, buyerToken);
        await buyerHub.StartAsync();
        await buyerHub.InvokeAsync("JoinConversation", conv.Id);

        // Before logout-all: sending over open WebSocket succeeds.
        var firstMsg = await buyerHub.InvokeAsync<MessageDto>(
            "SendMessage",
            conv.Id,
            new SendMessageRequest("Before logout-all", null, Guid.NewGuid()));
        Assert.NotEqual(Guid.Empty, firstMsg.Id);

        // Revoke all sessions (increments TokenVersion in PostgreSQL).
        var logoutAllResp = await buyerClient.PostAsync("/api/auth/logout-all", null);
        Assert.Equal(HttpStatusCode.NoContent, logoutAllResp.StatusCode);

        // On the SAME already-open WebSocket, invoking SendMessage MUST fail (no stale HttpContext.Items bypass).
        var ex = await Assert.ThrowsAsync<HubException>(() =>
            buyerHub.InvokeAsync<MessageDto>(
                "SendMessage",
                conv.Id,
                new SendMessageRequest("After logout-all should fail", null, Guid.NewGuid())));
        Assert.Contains("revoked", ex.Message, StringComparison.OrdinalIgnoreCase);

        // Confirm the server also terminates the revoked WebSocket connection.
        await Task.Delay(150);
        Assert.Equal(HubConnectionState.Disconnected, buyerHub.State);

        // Confirm the blocked message was NOT persisted.
        var history = await ownerClient.GetFromJsonAsync<PagedResponse<MessageDto>>(
            $"/api/conversations/{conv.Id}/messages",
            PostgresTestFixture.JsonOptions);
        Assert.Single(history!.Items);
        Assert.Equal(firstMsg.Id, history.Items[0].Id);
    }

    [Fact]
    public async Task High2_SignalR_WebSocket_DeactivatedAndUnverifiedUserAreBlockedOnOpenConnection()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "wsactown");
        var (buyer1Id, buyer1Token) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "wsactb1");
        var (buyer2Id, buyer2Token) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "wsactb2");

        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var buyer1Client = CreateAuthedClient(fixture.Factory, buyer1Token);
        using var buyer2Client = CreateAuthedClient(fixture.Factory, buyer2Token);

        var listing = await CreateListingAsync(ownerClient, "WS Active/Verified Listing");
        var conv1 = (await (await buyer1Client.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;
        var conv2 = (await (await buyer2Client.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        await using var buyer1Hub = BuildWebSocketHubConnection(fixture.Factory.Server, buyer1Token);
        await using var buyer2Hub = BuildWebSocketHubConnection(fixture.Factory.Server, buyer2Token);
        await buyer1Hub.StartAsync();
        await buyer2Hub.StartAsync();

        // Deactivate buyer1 in DB while WebSocket is open.
        await fixture.ExecuteDbAsync(db =>
            db.Users.Where(u => u.Id == buyer1Id)
                .ExecuteUpdateAsync(s => s.SetProperty(u => u.IsActive, false)));

        var inactiveEx = await Assert.ThrowsAsync<HubException>(() =>
            buyer1Hub.InvokeAsync<MessageDto>(
                "SendMessage",
                conv1.Id,
                new SendMessageRequest("Inactive user attempt", null, Guid.NewGuid())));
        Assert.Contains("inactive", inactiveEx.Message, StringComparison.OrdinalIgnoreCase);

        // Mark buyer2 email unverified in DB while WebSocket is open.
        await fixture.ExecuteDbAsync(db =>
            db.Users.Where(u => u.Id == buyer2Id)
                .ExecuteUpdateAsync(s => s
                    .SetProperty(u => u.IsEmailVerified, false)
                    .SetProperty(u => u.EmailVerifiedAtUtc, (DateTime?)null)));

        var unverifiedEx = await Assert.ThrowsAsync<HubException>(() =>
            buyer2Hub.InvokeAsync<MessageDto>(
                "SendMessage",
                conv2.Id,
                new SendMessageRequest("Unverified user attempt", null, Guid.NewGuid())));
        Assert.Contains("verification", unverifiedEx.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task High2_SignalR_WebSocket_ExpiredAccessTokenIsRejectedOnOpenConnection()
    {
        var clock = new MutableTimeProvider(DateTimeOffset.UtcNow);
        var emailSender = new FakeEmailSender();
        var tempStorage = Path.Combine(Path.GetTempPath(), $"iushare_ws_exp_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempStorage);

        try
        {
            await using var factory = fixture.CreateFactoryForEnvironment(
                "Testing",
                devIdentityEnabled: false,
                extraConfigOverrides: new Dictionary<string, string?>
                {
                    ["Jwt:AccessTokenExpirationMinutes"] = "5",
                    ["Jwt:ClockSkewSeconds"] = "5",
                    ["Storage:LocalRootPath"] = tempStorage
                },
                fakeEmailSender: emailSender,
                timeProvider: clock);

            var (_, ownerToken) = await RegisterVerifyAndLoginAsync(factory, emailSender, "wsexpown");
            var (_, buyerToken) = await RegisterVerifyAndLoginAsync(factory, emailSender, "wsexpbuy");

            using var ownerClient = CreateAuthedClient(factory, ownerToken);
            using var buyerClient = CreateAuthedClient(factory, buyerToken);

            var listing = await CreateListingAsync(ownerClient, "WS Expiry Listing");
            var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
                .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

            await using var buyerHub = BuildWebSocketHubConnection(factory.Server, buyerToken);
            await buyerHub.StartAsync();

            // Valid before expiry.
            var msg1 = await buyerHub.InvokeAsync<MessageDto>(
                "SendMessage",
                conv.Id,
                new SendMessageRequest("Before expiry", null, Guid.NewGuid()));
            Assert.NotEqual(Guid.Empty, msg1.Id);

            // Advance clock past 5 min expiration + 5 sec skew while WebSocket remains open.
            clock.Advance(TimeSpan.FromMinutes(6));

            var expiredEx = await Assert.ThrowsAsync<HubException>(() =>
                buyerHub.InvokeAsync<MessageDto>(
                    "SendMessage",
                    conv.Id,
                    new SendMessageRequest("After expiry should fail", null, Guid.NewGuid())));
            Assert.Contains("expired", expiredEx.Message, StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            if (Directory.Exists(tempStorage))
            {
                try { Directory.Delete(tempStorage, recursive: true); } catch { }
            }
        }
    }

    // =========================================================================
    // PRIORITY 3 — HIGH #3: SignalR SendMessage Per-User Rate Limiting
    // =========================================================================

    [Fact]
    public async Task High3_SignalR_SendMessage_EnforcesPerUserConcurrencyRateLimitIndependentlyOfRest()
    {
        var emailSender = new FakeEmailSender();
        var tempStorage = Path.Combine(Path.GetTempPath(), $"iushare_ws_rl_{Guid.NewGuid():N}");
        Directory.CreateDirectory(tempStorage);

        try
        {
            await using var factory = fixture.CreateFactoryForEnvironment(
                "Testing",
                devIdentityEnabled: false,
                extraConfigOverrides: new Dictionary<string, string?>
                {
                    ["SignalRRateLimit:SendMessagePermitLimit"] = "3",
                    ["SignalRRateLimit:SendMessageWindowSeconds"] = "60",
                    ["Storage:LocalRootPath"] = tempStorage
                },
                fakeEmailSender: emailSender);

            var (_, ownerToken) = await RegisterVerifyAndLoginAsync(factory, emailSender, "wsrlown");
            var (_, buyerToken) = await RegisterVerifyAndLoginAsync(factory, emailSender, "wsrlbuy");

            using var ownerClient = CreateAuthedClient(factory, ownerToken);
            using var buyerClient = CreateAuthedClient(factory, buyerToken);

            var listing = await CreateListingAsync(ownerClient, "WS RateLimit Listing");
            var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
                .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

            await using var buyerHub = BuildWebSocketHubConnection(factory.Server, buyerToken);
            await using var ownerHub = BuildWebSocketHubConnection(factory.Server, ownerToken);
            await buyerHub.StartAsync();
            await ownerHub.StartAsync();

            // Fire 8 concurrent SignalR SendMessage calls from buyer -> at most 3 may succeed.
            var tasks = Enumerable.Range(1, 8).Select(async i =>
            {
                try
                {
                    await buyerHub.InvokeAsync<MessageDto>(
                        "SendMessage",
                        conv.Id,
                        new SendMessageRequest($"Concurrent burst #{i}", null, Guid.NewGuid()));
                    return (Succeeded: true, Error: string.Empty);
                }
                catch (HubException ex)
                {
                    return (Succeeded: false, Error: ex.Message);
                }
            }).ToArray();

            var results = await Task.WhenAll(tasks);
            var succeeded = results.Count(r => r.Succeeded);
            var rejected = results.Where(r => !r.Succeeded).ToList();

            Assert.Equal(3, succeeded);
            Assert.Equal(5, rejected.Count);
            Assert.All(rejected, r => Assert.Contains("Rate limit exceeded", r.Error, StringComparison.OrdinalIgnoreCase));

            // Different user (owner) has an independent per-user SignalR bucket and succeeds immediately.
            var ownerMsg = await ownerHub.InvokeAsync<MessageDto>(
                "SendMessage",
                conv.Id,
                new SendMessageRequest("Owner is not rate-limited by buyer", null, Guid.NewGuid()));
            Assert.NotEqual(Guid.Empty, ownerMsg.Id);

            // REST endpoint rate limit is independent of SignalR limiter: buyer's REST send still succeeds.
            var restSend = await buyerClient.PostAsJsonAsync(
                $"/api/conversations/{conv.Id}/messages",
                new SendMessageRequest("REST endpoint remains independent", null, Guid.NewGuid()));
            Assert.Equal(HttpStatusCode.Created, restSend.StatusCode);
        }
        finally
        {
            if (Directory.Exists(tempStorage))
            {
                try { Directory.Delete(tempStorage, recursive: true); } catch { }
            }
        }
    }

    // =========================================================================
    // PRIORITY 6 — MEDIUM #6: Archived & Cancelled Listing Media Caching/Auth
    // =========================================================================

    [Fact]
    public async Task Medium6_ArchivedAndCancelledListingMedia_UsesPrivateNoStoreAndPreservesActivePublicAccess()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "archmedown");
        var (_, outsiderToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "archmedout");

        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var outsiderClient = CreateAuthedClient(fixture.Factory, outsiderToken);
        using var anonClient = fixture.CreateClient();

        // 1. Active listing -> public access with public, max-age=86400
        var activeListing = await CreateListingAsync(ownerClient, "Active Then Archived Media");
        using var form1 = CreatePngForm("file", "active.png");
        var img1 = (await (await ownerClient.PostAsync($"/api/listings/{activeListing.Id}/images/upload", form1))
            .Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;

        var publicResp = await anonClient.GetAsync(img1.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, publicResp.StatusCode);
        Assert.True(publicResp.Headers.CacheControl?.Public);
        Assert.Equal(TimeSpan.FromSeconds(86400), publicResp.Headers.CacheControl?.MaxAge);

        // 2. Archive listing -> anonymous & outsider get 404; owner gets 200 with Cache-Control: private, no-store
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{activeListing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Archived))).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync(img1.ImageUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsiderClient.GetAsync(img1.ImageUrl)).StatusCode);

        var ownerArchivedResp = await ownerClient.GetAsync(img1.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, ownerArchivedResp.StatusCode);
        Assert.True(ownerArchivedResp.Headers.CacheControl?.Private);
        Assert.True(ownerArchivedResp.Headers.CacheControl?.NoStore);
        Assert.False(ownerArchivedResp.Headers.CacheControl?.Public);
        Assert.Contains("Authorization", ownerArchivedResp.Headers.Vary);
        Assert.Equal(ValidPngBytes, await ownerArchivedResp.Content.ReadAsByteArrayAsync());

        // 3. Cancelled listing -> same private, no-store enforcement
        var cancelledListing = await CreateListingAsync(ownerClient, "Cancelled Media Listing");
        using var form2 = CreatePngForm("file", "cancelled.png");
        var img2 = (await (await ownerClient.PostAsync($"/api/listings/{cancelledListing.Id}/images/upload", form2))
            .Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{cancelledListing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Cancelled))).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync(img2.ImageUrl)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsiderClient.GetAsync(img2.ImageUrl)).StatusCode);

        var ownerCancelledResp = await ownerClient.GetAsync(img2.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, ownerCancelledResp.StatusCode);
        Assert.True(ownerCancelledResp.Headers.CacheControl?.Private);
        Assert.True(ownerCancelledResp.Headers.CacheControl?.NoStore);
    }

    // =========================================================================
    // PRIORITY 7 — MEDIUM #7: Archived & Cancelled Listing Conversations
    // =========================================================================

    [Fact]
    public async Task Medium7_Conversations_BlocksNewConversationOnArchivedOrCancelledListingWhilePreservingExistingHistory()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "archconvown");
        var (_, existingBuyerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "archconvb1");
        var (_, newBuyerToken) = await RegisterVerifyAndLoginAsync(fixture.Factory, fixture.EmailSender, "archconvb2");

        using var ownerClient = CreateAuthedClient(fixture.Factory, ownerToken);
        using var existingBuyerClient = CreateAuthedClient(fixture.Factory, existingBuyerToken);
        using var newBuyerClient = CreateAuthedClient(fixture.Factory, newBuyerToken);

        var listing = await CreateListingAsync(ownerClient, "Active Then Archived Listing");

        // Existing buyer creates conversation and exchanges a message while Active.
        var createResp = await existingBuyerClient.PostAsJsonAsync(
            "/api/conversations",
            new CreateConversationRequest(listing.Id));
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var existingConv = (await createResp.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        var msgResp = await existingBuyerClient.PostAsJsonAsync(
            $"/api/conversations/{existingConv.Id}/messages",
            new SendMessageRequest("Önceki mesaj geçmişi", null, Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.Created, msgResp.StatusCode);

        // Owner archives the listing.
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{listing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Archived))).StatusCode);

        // New buyer CANNOT start a conversation on the archived listing -> 404 NotFound (anti-enumeration).
        var blockedArchived = await newBuyerClient.PostAsJsonAsync(
            "/api/conversations",
            new CreateConversationRequest(listing.Id));
        Assert.Equal(HttpStatusCode.NotFound, blockedArchived.StatusCode);

        // Existing conversation & message history are preserved and remain accessible!
        var existingReuse = await existingBuyerClient.PostAsJsonAsync(
            "/api/conversations",
            new CreateConversationRequest(listing.Id));
        Assert.Equal(HttpStatusCode.OK, existingReuse.StatusCode);
        var reusedDto = (await existingReuse.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(existingConv.Id, reusedDto.Id);

        var history = await existingBuyerClient.GetFromJsonAsync<PagedResponse<MessageDto>>(
            $"/api/conversations/{existingConv.Id}/messages",
            PostgresTestFixture.JsonOptions);
        Assert.Single(history!.Items);
        Assert.Equal("Önceki mesaj geçmişi", history.Items[0].Content);

        // Cancelled listing also rejects new conversations with 404 NotFound.
        var cancelledListing = await CreateListingAsync(ownerClient, "Cancelled Listing No Chat");
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{cancelledListing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Cancelled))).StatusCode);

        var blockedCancelled = await newBuyerClient.PostAsJsonAsync(
            "/api/conversations",
            new CreateConversationRequest(cancelledListing.Id));
        Assert.Equal(HttpStatusCode.NotFound, blockedCancelled.StatusCode);
    }
}
