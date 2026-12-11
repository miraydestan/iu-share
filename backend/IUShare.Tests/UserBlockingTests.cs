using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.DTOs.Users;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class UserBlockingTests(PostgresTestFixture fixture)
{
    private const string StrongPassword = "IuShare!2026StrongPass";

    private async Task<(Guid UserId, HttpClient Client)> CreateAuthenticatedUserAsync(string namePrefix)
    {
        using var anonClient = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"blk.{tag}@ogr.iu.edu.tr";

        var regResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: $"{namePrefix} {tag}",
            Email: email,
            Password: StrongPassword,
            Faculty: "İktisat Fakültesi",
            Department: "YBS",
            Grade: "3. Sınıf",
            AcceptedTermsVersion: "1.0",
            BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);

        var otp = fixture.EmailSender.ExtractLatestSixDigitCode(email);
        var verifyResp = await anonClient.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        var loginResp = await anonClient.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, StrongPassword));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var tokens = (await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions))!;

        var authedClient = fixture.CreateClient();
        authedClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
        return (tokens.User.Id, authedClient);
    }

    [Fact]
    public async Task BlockAndUnblock_WorkEndToEnd_AndPreventSelfOrDuplicateBlocks()
    {
        var (userAId, clientA) = await CreateAuthenticatedUserAsync("UserA");
        var (userBId, clientB) = await CreateAuthenticatedUserAsync("UserB");
        using var _a = clientA;
        using var _b = clientB;

        // 1. Self-block rejected
        var selfBlockResp = await clientA.PostAsync($"/api/users/{userAId}/block", null);
        Assert.Equal(HttpStatusCode.BadRequest, selfBlockResp.StatusCode);

        // 2. Block succeeds and persists
        var blockResp = await clientA.PostAsync($"/api/users/{userBId}/block", null);
        Assert.Equal(HttpStatusCode.OK, blockResp.StatusCode);
        var blockedDto = (await blockResp.Content.ReadFromJsonAsync<BlockedUserDto>(PostgresTestFixture.JsonOptions))!;
        Assert.Equal(userBId, blockedDto.UserId);

        // 3. Duplicate block is idempotent and does not create a second DB row
        var dupBlockResp = await clientA.PostAsync($"/api/users/{userBId}/block", null);
        Assert.Equal(HttpStatusCode.OK, dupBlockResp.StatusCode);

        await fixture.ExecuteDbAsync(async db =>
        {
            var count = await db.UserBlocks.CountAsync(b => b.BlockerUserId == userAId && b.BlockedUserId == userBId);
            Assert.Equal(1, count);
        });

        // 4. Only blocker sees the block in /api/users/me/blocks; other user sees empty list
        var listA = (await clientA.GetFromJsonAsync<List<BlockedUserDto>>("/api/users/me/blocks", PostgresTestFixture.JsonOptions))!;
        Assert.Single(listA);
        Assert.Equal(userBId, listA[0].UserId);

        var listB = (await clientB.GetFromJsonAsync<List<BlockedUserDto>>("/api/users/me/blocks", PostgresTestFixture.JsonOptions))!;
        Assert.Empty(listB);

        // 5. Unblock succeeds and removes record
        var unblockResp = await clientA.DeleteAsync($"/api/users/{userBId}/block");
        Assert.Equal(HttpStatusCode.NoContent, unblockResp.StatusCode);

        var listAAfter = (await clientA.GetFromJsonAsync<List<BlockedUserDto>>("/api/users/me/blocks", PostgresTestFixture.JsonOptions))!;
        Assert.Empty(listAAfter);
    }

    [Fact]
    public async Task UnauthorizedUser_CannotBlockUnblockOrListBlocks()
    {
        var (userAId, clientA) = await CreateAuthenticatedUserAsync("AuthTarget");
        using var _a = clientA;
        using var anonClient = fixture.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/users/me/blocks")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.PostAsync($"/api/users/{userAId}/block", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.DeleteAsync($"/api/users/{userAId}/block")).StatusCode);
    }

    [Fact]
    public async Task Blocking_PreventsNewConversationsSendingMessagesAndBorrowRequests_WhilePreservingHistory()
    {
        var (_, ownerClient) = await CreateAuthenticatedUserAsync("Owner");
        var (buyerId, buyerClient) = await CreateAuthenticatedUserAsync("Buyer");
        using var _owner = ownerClient;
        using var _buyer = buyerClient;

        // Owner creates a Rent listing and a second Sale listing
        var rentListingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Hesap Makinesi Kiralık",
            Description: "Sınav dönemi için kiralık.",
            Category: ListingCategory.Electronics,
            Type: ListingType.Rent,
            Condition: ListingCondition.Used,
            Price: 50,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: RentalPeriod.Daily,
            DurationText: "3 gün",
            DurationDays: 3,
            Location: "Avcılar"));
        Assert.Equal(HttpStatusCode.Created, rentListingResp.StatusCode);
        var rentListing = (await rentListingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var saleListingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Ders Notları Satılık",
            Description: "Temiz ders notları.",
            Category: ListingCategory.LectureNotes,
            Type: ListingType.Sale,
            Condition: ListingCondition.Used,
            Price: 100,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, saleListingResp.StatusCode);
        var saleListing = (await saleListingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Buyer starts conversation on Rent listing and sends an initial message before blocking
        var convResp = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(rentListing.Id));
        Assert.Equal(HttpStatusCode.Created, convResp.StatusCode);
        var conv = (await convResp.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        var initialMsgResp = await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Merhaba, ürün müsait mi?"));
        Assert.Equal(HttpStatusCode.Created, initialMsgResp.StatusCode);

        // Owner blocks Buyer
        var blockResp = await ownerClient.PostAsync($"/api/users/{buyerId}/block", null);
        Assert.Equal(HttpStatusCode.OK, blockResp.StatusCode);

        // 1. Neither Buyer nor Owner can send messages in existing conversation
        var buyerSendBlocked = await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Engelden sonraki mesaj"));
        Assert.Equal(HttpStatusCode.Conflict, buyerSendBlocked.StatusCode);

        var ownerSendBlocked = await ownerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Engelleyen de gönderemez"));
        Assert.Equal(HttpStatusCode.Conflict, ownerSendBlocked.StatusCode);

        // 2. Existing message history is preserved
        var historyResp = await ownerClient.GetAsync($"/api/conversations/{conv.Id}/messages");
        Assert.Equal(HttpStatusCode.OK, historyResp.StatusCode);
        var historyJson = await historyResp.Content.ReadAsStringAsync();
        Assert.Contains("Merhaba, ürün müsait mi?", historyJson, StringComparison.Ordinal);

        // 3. Buyer cannot start a new conversation on another listing of Owner
        var newConvBlocked = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(saleListing.Id));
        Assert.Equal(HttpStatusCode.Conflict, newConvBlocked.StatusCode);

        // 4. Buyer cannot send a new borrow request on Owner's Rent listing
        var borrowBlocked = await buyerClient.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            ListingId: rentListing.Id,
            RequestedStartDateUtc: null,
            RequestedEndDateUtc: null,
            RequestedDurationDays: 2,
            RequestedDurationText: "2 gün",
            Message: "Ödünç almak istiyorum."));
        Assert.Equal(HttpStatusCode.Conflict, borrowBlocked.StatusCode);

        // 5. After Owner unblocks Buyer, new conversation & messaging work again
        var unblockResp = await ownerClient.DeleteAsync($"/api/users/{buyerId}/block");
        Assert.Equal(HttpStatusCode.NoContent, unblockResp.StatusCode);

        var newConvAfterUnblock = await buyerClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(saleListing.Id));
        Assert.Equal(HttpStatusCode.Created, newConvAfterUnblock.StatusCode);

        var msgAfterUnblock = await buyerClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Engel kalktıktan sonraki mesaj"));
        Assert.Equal(HttpStatusCode.Created, msgAfterUnblock.StatusCode);
    }
}
