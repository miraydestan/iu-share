using System.Net;
using System.Net.Http.Json;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class MessagingTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task Messaging_EnforcesParticipantAuthorizationReplyValidationAndUnreadTracking()
    {
        var owner = await fixture.SeedUserAsync("Chat Owner");
        var buyer = await fixture.SeedUserAsync("Chat Buyer");
        var outsider = await fixture.SeedUserAsync("Chat Outsider");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var buyerClient = fixture.CreateClient(buyer.Id);
        using var outsiderClient = fixture.CreateClient(outsider.Id);

        var listing1 = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Book A", "First book", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 100m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var listing2 = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Book B", "Second book", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 150m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Owner cannot start conversation on own listing -> 400
        var selfConv = await ownerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing1.Id));
        Assert.Equal(HttpStatusCode.BadRequest, selfConv.StatusCode);

        // Buyer creates conversation -> 201, second call returns existing -> 200
        var conv1Create = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing1.Id));
        Assert.Equal(HttpStatusCode.Created, conv1Create.StatusCode);
        var conv1 = (await conv1Create.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        var conv1Reuse = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing1.Id));
        Assert.Equal(HttpStatusCode.OK, conv1Reuse.StatusCode);
        var conv1Again = (await conv1Reuse.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(conv1.Id, conv1Again.Id);

        // Create second conversation for cross-conversation reply test
        var conv2 = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing2.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        // Outsider cannot view conversation, read messages, or send messages -> 403
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.GetAsync($"/api/conversations/{conv1.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.GetAsync($"/api/conversations/{conv1.Id}/messages")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.PostAsJsonAsync($"/api/conversations/{conv1.Id}/messages", new SendMessageRequest("Intruder", null))).StatusCode);

        // Blank message rejected -> 400
        var blankResp = await buyerClient.PostAsJsonAsync($"/api/conversations/{conv1.Id}/messages", new SendMessageRequest("   ", null));
        Assert.Equal(HttpStatusCode.BadRequest, blankResp.StatusCode);

        // Buyer sends message in conv1 and another in conv2
        var msg1 = (await (await buyerClient.PostAsJsonAsync($"/api/conversations/{conv1.Id}/messages", new SendMessageRequest("Is this still available?", null)))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;
        var msgInConv2 = (await (await buyerClient.PostAsJsonAsync($"/api/conversations/{conv2.Id}/messages", new SendMessageRequest("Message in conv2", null)))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;

        // Cross-conversation reply rejected -> 400
        var crossReply = await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv1.Id}/messages",
            new SendMessageRequest("Trying cross reply", msgInConv2.Id));
        Assert.Equal(HttpStatusCode.BadRequest, crossReply.StatusCode);

        // Valid same-conversation reply succeeds -> 201
        var validReplyResp = await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv1.Id}/messages",
            new SendMessageRequest("Yes, we can meet at Beyazıt.", msg1.Id));
        Assert.Equal(HttpStatusCode.Created, validReplyResp.StatusCode);
        var validReply = (await validReplyResp.Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(msg1.Id, validReply.ReplyToMessageId);
        Assert.Equal("Is this still available?", validReply.ReplyTo!.Content);

        // Unread count & mark read
        var buyerUnreadBefore = await buyerClient.GetFromJsonAsync<UnreadCountDto>("/api/conversations/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(1, buyerUnreadBefore!.UnreadCount);

        var markReadResp = await buyerClient.PostAsync($"/api/conversations/{conv1.Id}/read", null);
        Assert.Equal(HttpStatusCode.OK, markReadResp.StatusCode);

        var buyerUnreadAfter = await buyerClient.GetFromJsonAsync<UnreadCountDto>("/api/conversations/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(0, buyerUnreadAfter!.UnreadCount);

        // Non-sender cannot delete message -> 403; sender can soft-delete -> 204
        Assert.Equal(HttpStatusCode.Forbidden, (await ownerClient.DeleteAsync($"/api/conversations/{conv1.Id}/messages/{msg1.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await buyerClient.DeleteAsync($"/api/conversations/{conv1.Id}/messages/{msg1.Id}")).StatusCode);

        // Reply message still loads safely with deleted parent indicator
        var messages = await ownerClient.GetFromJsonAsync<PagedResponse<MessageDto>>($"/api/conversations/{conv1.Id}/messages", PostgresTestFixture.JsonOptions);
        Assert.Single(messages!.Items);
        Assert.True(messages.Items[0].ReplyTo!.IsDeleted);
        Assert.Null(messages.Items[0].ReplyTo!.Content);
    }

    [Fact]
    public async Task SendMessage_WithMaxLength160CharListingTitle_TruncatesNotificationTitleSafely()
    {
        var owner = await fixture.SeedUserAsync("Long Title Owner");
        var buyer = await fixture.SeedUserAsync("Long Title Buyer");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var buyerClient = fixture.CreateClient(buyer.Id);

        var longTitle = new string('A', 160);
        var listingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            longTitle, "Max length listing title test", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.New, 250m, "TRY", false, null, null, null, "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, listingResp.StatusCode);
        var listing = (await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var convResp = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id));
        Assert.Equal(HttpStatusCode.Created, convResp.StatusCode);
        var conv = (await convResp.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        // Previously crashed with PostgreSQL 22001 string truncation (500) because "New message about " + 160 chars = 178 > 160
        var msgResp = await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Hello, is this still available?", null));
        Assert.Equal(HttpStatusCode.Created, msgResp.StatusCode);

        var ownerNotifs = await ownerClient.GetFromJsonAsync<PagedResponse<IUShare.API.DTOs.Notifications.NotificationDto>>(
            "/api/notifications",
            PostgresTestFixture.JsonOptions);
        var notif = Assert.Single(ownerNotifs!.Items, n => n.ReferenceId == conv.Id);
        Assert.Equal("Yeni mesajın var", notif.Title);
        Assert.Equal("Long sana yeni bir mesaj gönderdi.", notif.Body);
        Assert.True(notif.Title.Length <= 160);
        Assert.True(notif.Body.Length <= 500);
    }

    [Fact]
    public async Task DeleteConversation_HidesOnlyForCallerPreservesOtherUserAndRestoresOnReopenOrNewMessage()
    {
        var owner = await fixture.SeedUserAsync("Delete Conv Owner");
        var buyer = await fixture.SeedUserAsync("Delete Conv Buyer");
        var outsider = await fixture.SeedUserAsync("Delete Conv Outsider");

        using var anonClient = fixture.CreateClient();
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var buyerClient = fixture.CreateClient(buyer.Id);
        using var outsiderClient = fixture.CreateClient(outsider.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Mikro İktisat Kitabı", "Temiz baskı", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 180m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var conv = (await (await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        var msg1 = (await (await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Kitap hâlâ müsait, yarın teslim edebilirim.")))
            .Content.ReadFromJsonAsync<MessageDto>(PostgresTestFixture.JsonOptions))!;

        // Auth & participant checks
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.DeleteAsync($"/api/conversations/{conv.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.DeleteAsync($"/api/conversations/{conv.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await buyerClient.DeleteAsync($"/api/conversations/{Guid.NewGuid()}")).StatusCode);

        // Buyer has 1 unread message before deleting conversation
        var buyerUnreadBefore = await buyerClient.GetFromJsonAsync<UnreadCountDto>("/api/conversations/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(1, buyerUnreadBefore!.UnreadCount);

        // Buyer deletes conversation -> 204 (and idempotent second call -> 204)
        Assert.Equal(HttpStatusCode.NoContent, (await buyerClient.DeleteAsync($"/api/conversations/{conv.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await buyerClient.DeleteAsync($"/api/conversations/{conv.Id}")).StatusCode);

        // Removed from buyer's conversation list & unread count drops to 0
        var buyerListAfterDelete = await buyerClient.GetFromJsonAsync<PagedResponse<ConversationDto>>("/api/conversations", PostgresTestFixture.JsonOptions);
        Assert.Empty(buyerListAfterDelete!.Items);

        var buyerUnreadAfterDelete = await buyerClient.GetFromJsonAsync<UnreadCountDto>("/api/conversations/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(0, buyerUnreadAfterDelete!.UnreadCount);

        // Owner's conversation list and messages remain completely unaffected
        var ownerList = await ownerClient.GetFromJsonAsync<PagedResponse<ConversationDto>>("/api/conversations", PostgresTestFixture.JsonOptions);
        Assert.Single(ownerList!.Items, c => c.Id == conv.Id);

        var ownerMessages = await ownerClient.GetFromJsonAsync<PagedResponse<MessageDto>>($"/api/conversations/{conv.Id}/messages", PostgresTestFixture.JsonOptions);
        Assert.Single(ownerMessages!.Items, m => m.Id == msg1.Id);

        // Re-opening via POST /api/conversations restores conversation in buyer's list with messages intact
        var reopenResp = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id));
        Assert.Equal(HttpStatusCode.OK, reopenResp.StatusCode);

        var buyerListAfterReopen = await buyerClient.GetFromJsonAsync<PagedResponse<ConversationDto>>("/api/conversations", PostgresTestFixture.JsonOptions);
        Assert.Single(buyerListAfterReopen!.Items, c => c.Id == conv.Id);

        // Delete again for buyer, then owner sends a new message -> automatically restores conversation for buyer
        Assert.Equal(HttpStatusCode.NoContent, (await buyerClient.DeleteAsync($"/api/conversations/{conv.Id}")).StatusCode);
        Assert.Empty((await buyerClient.GetFromJsonAsync<PagedResponse<ConversationDto>>("/api/conversations", PostgresTestFixture.JsonOptions))!.Items);

        var msg2Resp = await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Fiyatta indirim de yapabilirim."));
        Assert.Equal(HttpStatusCode.Created, msg2Resp.StatusCode);

        var buyerListAfterNewMsg = await buyerClient.GetFromJsonAsync<PagedResponse<ConversationDto>>("/api/conversations", PostgresTestFixture.JsonOptions);
        var restoredConv = Assert.Single(buyerListAfterNewMsg!.Items, c => c.Id == conv.Id);
        Assert.Equal("Fiyatta indirim de yapabilirim.", restoredConv.LastMessagePreview);
    }
}
