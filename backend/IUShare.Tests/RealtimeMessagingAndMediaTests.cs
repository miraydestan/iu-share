using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Hubs;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class RealtimeMessagingAndMediaTests(PostgresTestFixture fixture)
{
    // Minimal valid 1x1 PNG binary payload (real PNG magic bytes).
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

    // Minimal valid JPEG header bytes (FF D8 FF E0 ... FF D9).
    private static readonly byte[] ValidJpegBytes =
    [
        0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46,
        0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
        0x00, 0x01, 0x00, 0x00, 0xFF, 0xD9
    ];

    private async Task<(Guid UserId, string AccessToken)> RegisterVerifyAndLoginAsync(string prefix)
    {
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"{prefix}.{tag}@ogr.iu.edu.tr";
        var password = $"IuShare!{tag}9";

        using var anonClient = fixture.CreateClient();

        var regResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            $"{prefix} Student",
            email,
            password,
            "Mühendislik Fakültesi",
            "Bilgisayar Mühendisliği",
            "3. Sınıf"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var regDto = (await regResp.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions))!;

        var otp = fixture.EmailSender.ExtractLatestSixDigitCode(email);
        Assert.False(string.IsNullOrWhiteSpace(otp));

        var verifyResp = await anonClient.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password, "TestDevice"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var tokens = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        return (regDto.UserId, tokens.AccessToken);
    }

    private HubConnection BuildHubConnection(string? accessToken)
    {
        var server = fixture.Factory.Server;
        var hubUrl = new Uri(server.BaseAddress, ChatHub.HubRoute);

        return new HubConnectionBuilder()
            .WithUrl(hubUrl, options =>
            {
                options.HttpMessageHandlerFactory = _ => server.CreateHandler();
                options.Transports = HttpTransportType.LongPolling;
                if (!string.IsNullOrEmpty(accessToken))
                {
                    options.AccessTokenProvider = () => Task.FromResult<string?>(accessToken);
                }
            })
            .Build();
    }

    [Fact]
    public async Task ListingImageUpload_ValidatesContentEnforcesOwnershipAndCleansUpFiles()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync("imgowner");
        var (_, outsiderToken) = await RegisterVerifyAndLoginAsync("imgoutsider");

        using var ownerClient = fixture.CreateAuthenticatedClient(ownerToken);
        using var outsiderClient = fixture.CreateAuthenticatedClient(outsiderToken);
        using var anonClient = fixture.CreateClient();

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Hesap Makinesi",
            "Temiz bilimsel hesap makinesi",
            ListingCategory.Electronics,
            ListingType.Sale,
            ListingCondition.Used,
            400m,
            "TRY",
            false,
            null,
            null,
            null,
            "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // 1. Valid PNG upload succeeds (201) and is publicly readable via /api/media/listings/{id}
        using var pngForm = CreateFileForm("file", "photo.png", "image/png", ValidPngBytes);
        var upload1Resp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", pngForm);
        Assert.Equal(HttpStatusCode.Created, upload1Resp.StatusCode);
        var img1 = (await upload1Resp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.True(img1.IsPrimary);
        Assert.Equal("image/png", img1.ContentType);
        Assert.Equal($"/api/media/listings/{img1.Id}", img1.ImageUrl);

        var fetchResp = await anonClient.GetAsync(img1.ImageUrl);
        Assert.Equal(HttpStatusCode.OK, fetchResp.StatusCode);
        Assert.Equal("image/png", fetchResp.Content.Headers.ContentType?.MediaType);
        Assert.Equal("nosniff", fetchResp.Headers.GetValues("X-Content-Type-Options").Single());
        var downloadedBytes = await fetchResp.Content.ReadAsByteArrayAsync();
        Assert.Equal(ValidPngBytes, downloadedBytes);

        // 2. Second valid JPEG upload + set primary
        using var jpgForm = CreateFileForm("file", "second.jpg", "image/jpeg", ValidJpegBytes);
        var upload2Resp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", jpgForm);
        Assert.Equal(HttpStatusCode.Created, upload2Resp.StatusCode);
        var img2 = (await upload2Resp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.False(img2.IsPrimary);

        var setPrimaryResp = await ownerClient.PatchAsync($"/api/listings/{listing.Id}/images/{img2.Id}/primary", null);
        Assert.Equal(HttpStatusCode.OK, setPrimaryResp.StatusCode);

        // 3. Disguised non-image payload with .jpg extension is rejected (400)
        var fakeBytes = System.Text.Encoding.UTF8.GetBytes("<script>alert('xss')</script>");
        using var disguisedForm = CreateFileForm("file", "malicious.jpg", "image/jpeg", fakeBytes);
        var disguisedResp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", disguisedForm);
        Assert.Equal(HttpStatusCode.BadRequest, disguisedResp.StatusCode);

        // 4. Oversized file (> 5 MB) is rejected (400)
        var oversizedBytes = new byte[(5 * 1024 * 1024) + 128];
        Array.Copy(ValidPngBytes, oversizedBytes, ValidPngBytes.Length);
        using var bigForm = CreateFileForm("file", "huge.png", "image/png", oversizedBytes);
        var bigResp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", bigForm);
        Assert.Equal(HttpStatusCode.BadRequest, bigResp.StatusCode);

        // 5. Outsider cannot upload or delete listing images (403)
        using var outsiderForm = CreateFileForm("file", "intruder.png", "image/png", ValidPngBytes);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.PostAsync($"/api/listings/{listing.Id}/images/upload", outsiderForm)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.DeleteAsync($"/api/listings/{listing.Id}/images/{img1.Id}")).StatusCode);

        // 6. Owner removes img1 -> 204 and file is no longer accessible (404)
        var deleteResp = await ownerClient.DeleteAsync($"/api/listings/{listing.Id}/images/{img1.Id}");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync(img1.ImageUrl)).StatusCode);
    }

    [Fact]
    public async Task MessageAttachments_AreParticipantOnlyAndSupportPhotoOnlyMessagesAndCleanup()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync("attowner");
        var (_, buyerToken) = await RegisterVerifyAndLoginAsync("attbuyer");
        var (_, outsiderToken) = await RegisterVerifyAndLoginAsync("attoutsider");

        using var ownerClient = fixture.CreateAuthenticatedClient(ownerToken);
        using var buyerClient = fixture.CreateAuthenticatedClient(buyerToken);
        using var outsiderClient = fixture.CreateAuthenticatedClient(outsiderToken);
        using var anonClient = fixture.CreateClient();

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Lineer Cebir Notları",
            "Temiz fotokopi notlar",
            ListingCategory.LectureNotes,
            ListingType.Sale,
            ListingCondition.Used,
            80m,
            "TRY",
            false,
            null,
            null,
            null,
            "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        // Photo-only message (empty content caption) succeeds -> 201
        using var mediaForm = CreateFileForm("files", "notes.png", "image/png", ValidPngBytes);
        var sendResp = await buyerClient.PostAsync($"/api/conversations/{conv.Id}/messages/media", mediaForm);
        Assert.Equal(HttpStatusCode.Created, sendResp.StatusCode);
        var msg = (await sendResp.Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.NotNull(msg.Attachments);
        var att = Assert.Single(msg.Attachments!);
        Assert.Equal("image/png", att.ContentType);

        // Both participants can download the private attachment -> 200
        var buyerDl = await buyerClient.GetAsync(att.Url);
        Assert.Equal(HttpStatusCode.OK, buyerDl.StatusCode);
        Assert.Equal(ValidPngBytes, await buyerDl.Content.ReadAsByteArrayAsync());

        var ownerDl = await ownerClient.GetAsync(att.Url);
        Assert.Equal(HttpStatusCode.OK, ownerDl.StatusCode);

        // Unauthenticated user -> 401; Authenticated outsider -> 403
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync(att.Url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.GetAsync(att.Url)).StatusCode);

        // Invalid attachment rejected -> 400
        using var badForm = CreateFileForm("files", "bad.txt", "text/plain", "not an image"u8.ToArray());
        Assert.Equal(HttpStatusCode.BadRequest, (await buyerClient.PostAsync($"/api/conversations/{conv.Id}/messages/media", badForm)).StatusCode);

        // Deleting message removes attachment access -> 404
        Assert.Equal(HttpStatusCode.NoContent, (await buyerClient.DeleteAsync($"/api/conversations/{conv.Id}/messages/{msg.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await ownerClient.GetAsync(att.Url)).StatusCode);
    }

    [Fact]
    public async Task Messaging_SupportsIdempotencyLatestFirstPaginationAndDeliveryStatus()
    {
        var (_, ownerToken) = await RegisterVerifyAndLoginAsync("pageowner");
        var (_, buyerToken) = await RegisterVerifyAndLoginAsync("pagebuyer");

        using var ownerClient = fixture.CreateAuthenticatedClient(ownerToken);
        using var buyerClient = fixture.CreateAuthenticatedClient(buyerToken);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Masa Lambası",
            "Yurt odası için LED lamba",
            ListingCategory.HomeAndDorm,
            ListingType.Sale,
            ListingCondition.Used,
            250m,
            "TRY",
            false,
            null,
            null,
            null,
            "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        // Idempotency via ClientMessageId: duplicate retries return identical message ID
        var clientMsgId = Guid.NewGuid();
        var m1 = (await (await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Message 1", null, clientMsgId)))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;

        var m1Retry = (await (await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Message 1", null, clientMsgId)))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(m1.Id, m1Retry.Id);
        Assert.Equal("Sent", m1.Status);

        // Send 2 more messages -> total 3
        var m2 = (await (await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Message 2")))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;
        var m3 = (await (await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Message 3")))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;

        // LatestFirst pagination: page 1 (size 2) returns [m2, m3] chronologically; page 2 returns [m1]
        var page1 = (await buyerClient.GetFromJsonAsync<PagedResponse<MessageDto>>(
            $"/api/conversations/{conv.Id}/messages?page=1&pageSize=2&latestFirst=true",
            PostgresTestFixture.JsonOptions))!;
        Assert.Equal(3, page1.TotalCount);
        Assert.True(page1.HasNextPage);
        Assert.Equal([m2.Id, m3.Id], page1.Items.Select(i => i.Id).ToArray());

        var page2 = (await buyerClient.GetFromJsonAsync<PagedResponse<MessageDto>>(
            $"/api/conversations/{conv.Id}/messages?page=2&pageSize=2&latestFirst=true",
            PostgresTestFixture.JsonOptions))!;
        Assert.Single(page2.Items);
        Assert.Equal(m1.Id, page2.Items[0].Id);
        Assert.False(page2.HasNextPage);

        // Delivery & Read status transition
        var delivResp = await ownerClient.PostAsync($"/api/conversations/{conv.Id}/messages/{m1.Id}/delivered", null);
        Assert.Equal(HttpStatusCode.OK, delivResp.StatusCode);
        var delivDto = (await delivResp.Content.ReadFromJsonAsync<MarkDeliveredResultDto>(PostgresTestFixture.JsonOptions))!;
        Assert.True(delivDto.Updated);

        var readResp = await ownerClient.PostAsync($"/api/conversations/{conv.Id}/read", null);
        Assert.Equal(HttpStatusCode.OK, readResp.StatusCode);

        var afterRead = (await buyerClient.GetFromJsonAsync<PagedResponse<MessageDto>>(
            $"/api/conversations/{conv.Id}/messages?page=1&pageSize=10",
            PostgresTestFixture.JsonOptions))!;
        var updatedM1 = Assert.Single(afterRead.Items, x => x.Id == m1.Id);
        Assert.Equal("Read", updatedM1.Status);
        Assert.NotNull(updatedM1.DeliveredAtUtc);
        Assert.NotNull(updatedM1.ReadAtUtc);
    }

    [Fact]
    public async Task SignalR_EnforcesJwtAuthParticipantIsolationMultiDeviceAndRealtimeReceipts()
    {
        var (ownerId, ownerToken) = await RegisterVerifyAndLoginAsync("huba");
        var (buyerId, buyerToken) = await RegisterVerifyAndLoginAsync("hubb");
        var (_, outsiderToken) = await RegisterVerifyAndLoginAsync("hubc");

        // 1. Invalid / missing JWT is rejected at SignalR handshake
        await using (var unauthConn = BuildHubConnection(null))
        {
            await Assert.ThrowsAsync<HttpRequestException>(() => unauthConn.StartAsync());
        }

        await using (var invalidTokenConn = BuildHubConnection("invalid.jwt.token"))
        {
            await Assert.ThrowsAsync<HttpRequestException>(() => invalidTokenConn.StartAsync());
        }

        using var ownerClient = fixture.CreateAuthenticatedClient(ownerToken);
        using var buyerClient = fixture.CreateAuthenticatedClient(buyerToken);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Bisiklet Kaskı",
            "Az kullanılmış kask",
            ListingCategory.BicyclesAndTransport,
            ListingType.Sale,
            ListingCondition.Used,
            350m,
            "TRY",
            false,
            null,
            null,
            null,
            "Vezneciler")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        await using var ownerHub = BuildHubConnection(ownerToken);
        await using var buyerHubDevice1 = BuildHubConnection(buyerToken);
        await using var buyerHubDevice2 = BuildHubConnection(buyerToken);
        await using var outsiderHub = BuildHubConnection(outsiderToken);

        var ownerReceived = new TaskCompletionSource<MessageDto>(TaskCreationOptions.RunContinuationsAsynchronously);
        var buyerDevice2Received = new TaskCompletionSource<MessageDto>(TaskCreationOptions.RunContinuationsAsynchronously);
        var outsiderReceivedAny = false;
        var buyerReadEvent = new TaskCompletionSource<MessagesReadEventDto>(TaskCreationOptions.RunContinuationsAsynchronously);
        var buyerDeliveredEvent = new TaskCompletionSource<MessageDeliveredEventDto>(TaskCreationOptions.RunContinuationsAsynchronously);

        ownerHub.On<MessageDto>(ChatHub.ReceiveMessageEvent, m => ownerReceived.TrySetResult(m));
        buyerHubDevice2.On<MessageDto>(ChatHub.ReceiveMessageEvent, m => buyerDevice2Received.TrySetResult(m));
        outsiderHub.On<MessageDto>(ChatHub.ReceiveMessageEvent, _ => outsiderReceivedAny = true);
        buyerHubDevice1.On<MessagesReadEventDto>(ChatHub.MessagesReadEvent, e => buyerReadEvent.TrySetResult(e));
        buyerHubDevice1.On<MessageDeliveredEventDto>(ChatHub.MessageDeliveredEvent, e => buyerDeliveredEvent.TrySetResult(e));

        await ownerHub.StartAsync();
        await buyerHubDevice1.StartAsync();
        await buyerHubDevice2.StartAsync();
        await outsiderHub.StartAsync();

        // Outsider cannot join someone else's conversation group
        await Assert.ThrowsAsync<HubException>(() => outsiderHub.InvokeAsync("JoinConversation", conv.Id));

        // Participants join conversation
        await ownerHub.InvokeAsync("JoinConversation", conv.Id);
        await buyerHubDevice1.InvokeAsync("JoinConversation", conv.Id);

        // Buyer sends message via SignalR Hub -> persisted & delivered to owner AND buyer's 2nd device, NOT outsider
        var sentDto = await buyerHubDevice1.InvokeAsync<MessageDto>(
            "SendMessage",
            conv.Id,
            new SendMessageRequest("Merhaba, kask hâlâ satılık mı?", null, Guid.NewGuid()));

        var ownerMsg = await ownerReceived.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var buyerD2Msg = await buyerDevice2Received.Task.WaitAsync(TimeSpan.FromSeconds(5));

        Assert.Equal(sentDto.Id, ownerMsg.Id);
        Assert.Equal(buyerId, ownerMsg.SenderId);
        Assert.Equal(sentDto.Id, buyerD2Msg.Id);

        // Owner acknowledges delivery & marks read -> Buyer receives live receipts
        await ownerHub.InvokeAsync<MarkDeliveredResultDto>("AcknowledgeDelivered", conv.Id, sentDto.Id);
        var deliveredEvt = await buyerDeliveredEvent.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(sentDto.Id, deliveredEvt.MessageId);
        Assert.Equal(ownerId, deliveredEvt.DeliveredToUserId);

        await ownerHub.InvokeAsync<MarkReadResultDto>("MarkAsRead", conv.Id);
        var readEvt = await buyerReadEvent.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(conv.Id, readEvt.ConversationId);
        Assert.Equal(ownerId, readEvt.ReadByUserId);
        Assert.Equal(1, readEvt.MarkedCount);

        // Confirm outsider never received any private message
        await Task.Delay(150);
        Assert.False(outsiderReceivedAny);
    }

    [Fact]
    public async Task LocalFileStorage_RejectsPathTraversalAttempts()
    {
        using var scope = fixture.Factory.Services.CreateScope();
        var storage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();

        Assert.Null(await storage.OpenReadAsync("../appsettings.json"));
        Assert.Null(await storage.OpenReadAsync("..\\appsettings.json"));
        Assert.Null(await storage.OpenReadAsync("/etc/passwd"));
        Assert.Null(await storage.OpenReadAsync("listings/../../secrets.json"));
    }

    private static MultipartFormDataContent CreateFileForm(
        string fieldName,
        string fileName,
        string contentType,
        byte[] bytes)
    {
        var form = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(bytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        form.Add(fileContent, fieldName, fileName);
        return form;
    }
}
