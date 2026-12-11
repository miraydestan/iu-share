using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using IUShare.API.Data;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class AccountDeletionTests(PostgresTestFixture fixture)
{
    private const string StrongPassword = "IuShare!2026StrongPass";

    // Valid 1x1 PNG (89 50 4E 47 0D 0A 1A 0A ...)
    private static readonly byte[] MinimalValidPngBytes = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2Z0AAAAASUVORK5CYII=");

    private async Task<(Guid UserId, string Email, AuthTokenResponseDto Tokens)> RegisterVerifyAndLoginAsync()
    {
        using var client = fixture.CreateClient();
        var tag = Guid.NewGuid().ToString("N")[..10];
        var email = $"del.{tag}@ogr.iu.edu.tr";

        var regResp = await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Silinecek Kullanıcı",
            Email: email,
            Password: StrongPassword,
            Faculty: "İktisat Fakültesi",
            Department: "YBS",
            Grade: "3. Sınıf",
            AcceptedTermsVersion: "1.0",
            BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);

        var regDto = await regResp.Content.ReadFromJsonAsync<RegisterResponseDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(regDto);

        var otp = fixture.EmailSender.ExtractLatestSixDigitCode(email);
        var verifyResp = await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(email, otp));
        Assert.Equal(HttpStatusCode.OK, verifyResp.StatusCode);

        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(
            Email: email,
            Password: StrongPassword,
            DeviceName: "Test Device"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);

        var tokens = await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(tokens);

        return (regDto!.UserId, email, tokens!);
    }

    private static MultipartFormDataContent CreatePngMultipart(string fileName = "photo.png")
    {
        var content = new MultipartFormDataContent();
        var fileContent = new ByteArrayContent(MinimalValidPngBytes);
        fileContent.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        content.Add(fileContent, "file", fileName);
        return content;
    }

    [Fact]
    public async Task DeleteCurrentAccount_Unauthenticated_ReturnsUnauthorized()
    {
        using var client = fixture.CreateClient();
        var response = await client.DeleteAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task DeleteCurrentAccount_SuccessfulDeletion_AnonymizesPiiDeletesMediaAndInvalidatesTokens()
    {
        var (userId, originalEmail, tokens) = await RegisterVerifyAndLoginAsync();

        using var jwtClient = fixture.CreateClient();
        jwtClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);

        // 1. Upload avatar
        using var avatarForm = CreatePngMultipart("avatar.png");
        var avatarResp = await jwtClient.PostAsync("/api/users/me/avatar", avatarForm);
        Assert.Equal(HttpStatusCode.OK, avatarResp.StatusCode);

        // 2. Create listing + upload listing image
        var listingResp = await jwtClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Silinecek İlan",
            Description: "Test açıklaması",
            Category: ListingCategory.BooksAndResources,
            Type: ListingType.Sale,
            Condition: ListingCondition.New,
            Price: 100m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, listingResp.StatusCode);
        var listing = await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(listing);

        using var listingImgForm = CreatePngMultipart("listing.png");
        var listingImgResp = await jwtClient.PostAsync($"/api/listings/{listing!.Id}/images/upload", listingImgForm);
        Assert.Equal(HttpStatusCode.Created, listingImgResp.StatusCode);

        // 3. Register push token & notification preferences
        var pushResp = await jwtClient.PutAsJsonAsync("/api/notifications/push-tokens", new RegisterPushTokenRequest(
            ExpoPushToken: $"ExponentPushToken[test-{Guid.NewGuid():N}]",
            Platform: PushPlatform.Ios,
            DeviceId: "ios-device-1",
            DeviceName: "iPhone",
            AppVersion: "1.0.0"));
        Assert.Equal(HttpStatusCode.OK, pushResp.StatusCode);

        var prefResp = await jwtClient.PutAsJsonAsync("/api/notifications/preferences", new UpdateNotificationPreferencesRequest(
            PushEnabled: true,
            NewMessageEnabled: false,
            BorrowRequestEnabled: true,
            NewListingEnabled: true,
            ListingFavoritedEnabled: true,
            SystemEnabled: true));
        Assert.Equal(HttpStatusCode.OK, prefResp.StatusCode);

        // Capture storage keys before deletion
        string? listingStorageKey = null;
        string? avatarUrl = null;
        await fixture.ExecuteDbAsync(async db =>
        {
            var u = await db.Users.AsNoTracking().SingleAsync(x => x.Id == userId);
            avatarUrl = u.AvatarUrl;
            var img = await db.ListingImages.AsNoTracking().SingleAsync(x => x.ListingId == listing.Id);
            listingStorageKey = img.StorageKey;
        });
        Assert.False(string.IsNullOrWhiteSpace(avatarUrl));
        Assert.False(string.IsNullOrWhiteSpace(listingStorageKey));

        var fileName = Path.GetFileName(avatarUrl!);
        var avatarStorageKey = $"avatars/{userId:N}/{fileName}";

        using (var scope = fixture.Factory.Services.CreateScope())
        {
            var storage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();
            await using var avatarStream = await storage.OpenReadAsync(avatarStorageKey);
            await using var listingStream = await storage.OpenReadAsync(listingStorageKey!);
            Assert.NotNull(avatarStream);
            Assert.NotNull(listingStream);
        }

        // 4. Delete account
        var deleteResp = await jwtClient.DeleteAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);

        // 5. Verify DB anonymization and cleanup
        await fixture.ExecuteDbAsync(async db =>
        {
            var deletedUser = await db.Users.AsNoTracking().SingleAsync(u => u.Id == userId);
            Assert.False(deletedUser.IsActive);
            Assert.NotNull(deletedUser.DeletedAtUtc);
            Assert.Equal("Silinmiş Kullanıcı", deletedUser.FullName);
            Assert.Null(deletedUser.PasswordHash);
            Assert.Null(deletedUser.Faculty);
            Assert.Null(deletedUser.Department);
            Assert.Null(deletedUser.Grade);
            Assert.Null(deletedUser.AvatarUrl);
            Assert.False(deletedUser.IsEmailVerified);
            Assert.Null(deletedUser.EmailVerifiedAtUtc);
            Assert.Equal($"deleted-{userId:N}@deleted.vefalas.local", deletedUser.Email);

            var archivedListing = await db.Listings.AsNoTracking().SingleAsync(l => l.Id == listing.Id);
            Assert.True(archivedListing.IsDeleted);
            Assert.Equal(ListingStatus.Archived, archivedListing.Status);
            Assert.NotNull(archivedListing.DeletedAtUtc);

            Assert.Empty(await db.ListingImages.AsNoTracking().Where(i => i.ListingId == listing.Id).ToListAsync());
            Assert.Empty(await db.RefreshTokens.AsNoTracking().Where(t => t.UserId == userId).ToListAsync());
            Assert.Empty(await db.UserPushTokens.AsNoTracking().Where(t => t.UserId == userId).ToListAsync());
            Assert.Empty(await db.UserNotificationPreferences.AsNoTracking().Where(p => p.UserId == userId).ToListAsync());
            Assert.Empty(await db.EmailVerificationTokens.AsNoTracking().Where(t => t.UserId == userId).ToListAsync());

            var outboxItems = await db.MediaDeletionOutbox
                .AsNoTracking()
                .Where(m => m.StorageKey == avatarStorageKey || m.StorageKey == listingStorageKey)
                .ToListAsync();
            Assert.Equal(2, outboxItems.Count);
            Assert.All(outboxItems, item =>
            {
                Assert.Equal(MediaDeletionStatus.Completed, item.Status);
                Assert.Equal(1, item.AttemptCount);
                Assert.NotNull(item.CompletedAtUtc);
                Assert.Null(item.LastError);
            });
        });

        // 6. Verify physical media cleanup
        using (var scope = fixture.Factory.Services.CreateScope())
        {
            var storage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();
            Assert.Null(await storage.OpenReadAsync(avatarStorageKey));
            Assert.Null(await storage.OpenReadAsync(listingStorageKey!));
        }

        // 7. Verify old JWT and repeated delete requests are rejected
        Assert.Equal(HttpStatusCode.Unauthorized, (await jwtClient.GetAsync("/api/users/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await jwtClient.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await jwtClient.DeleteAsync("/api/users/me")).StatusCode);

        // 8. Verify old Refresh Token is rejected
        using var anonClient = fixture.CreateClient();
        var refreshResp = await anonClient.PostAsJsonAsync("/api/auth/refresh", new RefreshTokenRequest(tokens.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, refreshResp.StatusCode);

        // 9. Verify original email can be re-registered
        var reRegisterResp = await anonClient.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            FullName: "Yeni Hesap",
            Email: originalEmail,
            Password: StrongPassword,
            Faculty: null,
            Department: null,
            Grade: null,
            AcceptedTermsVersion: "1.0",
            BirthDate: "2000-01-15"));
        Assert.Equal(HttpStatusCode.Created, reRegisterResp.StatusCode);
    }

    [Fact]
    public async Task DeleteCurrentAccount_PreservesOtherUsersConversationsMessagesAndData()
    {
        var userA = await fixture.SeedUserAsync("Kullanıcı A");
        var userB = await fixture.SeedUserAsync("Kullanıcı B");

        using var clientA = fixture.CreateClient(userA.Id);
        using var clientB = fixture.CreateClient(userB.Id);

        // User B creates a listing
        var listingBResp = await clientB.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Kullanıcı B İlanı",
            Description: "Korunması gereken ilan",
            Category: ListingCategory.BooksAndResources,
            Type: ListingType.Rent,
            Condition: ListingCondition.New,
            Price: 50m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: RentalPeriod.Weekly,
            DurationText: "1 hafta",
            DurationDays: 7,
            Location: "Avcılar"));
        Assert.Equal(HttpStatusCode.Created, listingBResp.StatusCode);
        var listingB = await listingBResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(listingB);

        // User A favorites User B's listing, starts a conversation, and sends a message
        var favResp = await clientA.PostAsync($"/api/favorites/{listingB!.Id}", null);
        Assert.True(favResp.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created or HttpStatusCode.NoContent);

        var convResp = await clientA.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listingB.Id));
        Assert.True(convResp.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
        var conv = await convResp.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(conv);

        var msgAResp = await clientA.PostAsJsonAsync($"/api/conversations/{conv!.Id}/messages", new SendMessageRequest(
            Content: "Merhaba, kitap hala uygun mu?",
            ReplyToMessageId: null,
            ClientMessageId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.Created, msgAResp.StatusCode);

        var msgBResp = await clientB.PostAsJsonAsync($"/api/conversations/{conv.Id}/messages", new SendMessageRequest(
            Content: "Evet uygun!",
            ReplyToMessageId: null,
            ClientMessageId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.Created, msgBResp.StatusCode);

        // User A creates a pending borrow request on User B's listing
        var borrowResp = await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            ListingId: listingB.Id,
            RequestedStartDateUtc: null,
            RequestedEndDateUtc: null,
            RequestedDurationDays: 7,
            RequestedDurationText: "1 hafta",
            Message: "Ödünç alabilir miyim?"));
        Assert.Equal(HttpStatusCode.Created, borrowResp.StatusCode);
        var borrowReq = await borrowResp.Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(borrowReq);

        // Cannot delete another user via /api/users/{id}
        var deleteOtherResp = await clientA.DeleteAsync($"/api/users/{userB.Id}");
        Assert.True(deleteOtherResp.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.MethodNotAllowed);

        // User A deletes own account
        var deleteAResp = await clientA.DeleteAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.NoContent, deleteAResp.StatusCode);

        // User B's account, listing, and conversation/messages remain intact
        var userBProfileResp = await clientB.GetAsync("/api/users/me");
        Assert.Equal(HttpStatusCode.OK, userBProfileResp.StatusCode);

        var userBMessagesResp = await clientB.GetAsync($"/api/conversations/{conv.Id}/messages");
        Assert.Equal(HttpStatusCode.OK, userBMessagesResp.StatusCode);
        var messagesJson = await userBMessagesResp.Content.ReadAsStringAsync();
        Assert.Contains("Merhaba, kitap hala uygun mu?", messagesJson, StringComparison.Ordinal);
        Assert.Contains("Evet uygun!", messagesJson, StringComparison.Ordinal);

        await fixture.ExecuteDbAsync(async db =>
        {
            var dbUserB = await db.Users.AsNoTracking().SingleAsync(u => u.Id == userB.Id);
            Assert.True(dbUserB.IsActive);
            Assert.Null(dbUserB.DeletedAtUtc);

            var dbListingB = await db.Listings.AsNoTracking().SingleAsync(l => l.Id == listingB.Id);
            Assert.False(dbListingB.IsDeleted);
            Assert.Equal(ListingStatus.Active, dbListingB.Status);

            var dbConv = await db.Conversations.AsNoTracking().SingleAsync(c => c.Id == conv.Id);
            Assert.Null(dbConv.OwnerDeletedAtUtc); // User B (owner) still sees the conversation
            Assert.NotNull(dbConv.ParticipantDeletedAtUtc); // User A's side is marked deleted

            var dbBorrow = await db.BorrowRequests.AsNoTracking().SingleAsync(b => b.Id == borrowReq!.Id);
            Assert.Equal(BorrowRequestStatus.Cancelled, dbBorrow.Status);

            Assert.Empty(await db.Favorites.AsNoTracking().Where(f => f.UserId == userA.Id).ToListAsync());
        });

        // Attempting to send a new message to the deleted user (User A) is rejected
        var sendAfterDeleteResp = await clientB.PostAsJsonAsync($"/api/conversations/{conv.Id}/messages", new SendMessageRequest(
            Content: "Silinmiş kullanıcıya mesaj",
            ReplyToMessageId: null,
            ClientMessageId: Guid.NewGuid()));
        Assert.Equal(HttpStatusCode.Conflict, sendAfterDeleteResp.StatusCode);

        // Ensure no Message, Notification, or PushOutbox was created and ParticipantDeletedAtUtc was NOT cleared
        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.False(await db.Messages.AsNoTracking().AnyAsync(m =>
                m.ConversationId == conv.Id && m.Content == "Silinmiş kullanıcıya mesaj"));
            Assert.Empty(await db.Notifications.AsNoTracking().Where(n => n.UserId == userA.Id).ToListAsync());
            Assert.Empty(await db.PushOutbox.AsNoTracking().Where(p => p.UserId == userA.Id).ToListAsync());
            var dbConvAfter = await db.Conversations.AsNoTracking().SingleAsync(c => c.Id == conv.Id);
            Assert.NotNull(dbConvAfter.ParticipantDeletedAtUtc);
        });
    }

    [Fact]
    public async Task ConcurrentAccountDeletionAndSendMessage_RemainsConsistent()
    {
        var userA = await fixture.SeedUserAsync("Concurrent A");
        var userB = await fixture.SeedUserAsync("Concurrent B");

        using var clientA = fixture.CreateClient(userA.Id);
        using var clientB = fixture.CreateClient(userB.Id);

        var listingBResp = await clientB.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Eşzamanlı Test İlanı",
            Description: "Açıklama",
            Category: ListingCategory.BooksAndResources,
            Type: ListingType.Sale,
            Condition: ListingCondition.New,
            Price: 20m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, listingBResp.StatusCode);
        var listingB = await listingBResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions);

        var convResp = await clientA.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listingB!.Id));
        Assert.True(convResp.StatusCode is HttpStatusCode.OK or HttpStatusCode.Created);
        var conv = await convResp.Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions);

        var deleteTask = clientA.DeleteAsync("/api/users/me");
        var sendTask = clientB.PostAsJsonAsync($"/api/conversations/{conv!.Id}/messages", new SendMessageRequest(
            Content: "Eşzamanlı mesaj",
            ReplyToMessageId: null,
            ClientMessageId: Guid.NewGuid()));

        var deleteResp = await deleteTask;
        var sendResp = await sendTask;

        Assert.Equal(HttpStatusCode.NoContent, deleteResp.StatusCode);
        Assert.True(
            sendResp.StatusCode is HttpStatusCode.Created or HttpStatusCode.Conflict,
            $"Unexpected SendMessage status: {(int)sendResp.StatusCode} {sendResp.StatusCode}: {await sendResp.Content.ReadAsStringAsync()}");

        await fixture.ExecuteDbAsync(async db =>
        {
            var dbUserA = await db.Users.AsNoTracking().SingleAsync(u => u.Id == userA.Id);
            Assert.False(dbUserA.IsActive);
            Assert.NotNull(dbUserA.DeletedAtUtc);

            // Regardless of which operation committed first, deleted user has no notifications/outbox and side is marked deleted
            Assert.Empty(await db.Notifications.AsNoTracking().Where(n => n.UserId == userA.Id).ToListAsync());
            Assert.Empty(await db.PushOutbox.AsNoTracking().Where(p => p.UserId == userA.Id).ToListAsync());

            var dbConv = await db.Conversations.AsNoTracking().SingleAsync(c => c.Id == conv.Id);
            if (sendResp.StatusCode == HttpStatusCode.Conflict)
            {
                Assert.False(await db.Messages.AsNoTracking().AnyAsync(m => m.ConversationId == conv.Id));
                Assert.NotNull(dbConv.ParticipantDeletedAtUtc);
            }
        });
    }

    [Fact]
    public async Task MediaDeletionOutbox_FailedDeletionRetriesInBackgroundAndIsIdempotent()
    {
        var storageKey = $"avatars/{Guid.NewGuid():N}/retry_test.png";
        var itemId = Guid.CreateVersion7();
        var utcNow = DateTime.UtcNow;

        await fixture.ExecuteDbAsync(async db =>
        {
            db.MediaDeletionOutbox.Add(new MediaDeletionOutboxItem
            {
                Id = itemId,
                StorageKey = storageKey,
                Status = MediaDeletionStatus.Pending,
                AttemptCount = 0,
                MaxAttempts = 6,
                NextAttemptAtUtc = utcNow
            });
            await db.SaveChangesAsync();
        });

        var failingStorage = new FailingThenSucceedingStorageService(failuresRemaining: 1);
        var services = new ServiceCollection();
        services.AddDbContext<ApplicationDbContext>(o => o.UseNpgsql(fixture.TestConnectionString));
        services.AddSingleton<IFileStorageService>(failingStorage);
        await using var provider = services.BuildServiceProvider();

        var processor = new MediaDeletionProcessor(
            provider.GetRequiredService<IServiceScopeFactory>(),
            TimeProvider.System,
            NullLogger<MediaDeletionProcessor>.Instance);

        // 1. First attempt fails -> remains Pending with AttemptCount = 1 and LastError recorded
        var firstProcessed = await processor.ProcessDueBatchAsync();
        Assert.Equal(1, firstProcessed);

        await fixture.ExecuteDbAsync(async db =>
        {
            var item = await db.MediaDeletionOutbox.AsNoTracking().SingleAsync(i => i.Id == itemId);
            Assert.Equal(MediaDeletionStatus.Pending, item.Status);
            Assert.Equal(1, item.AttemptCount);
            Assert.False(string.IsNullOrWhiteSpace(item.LastError));
            Assert.True(item.NextAttemptAtUtc > utcNow);

            // Make due immediately for background retry test
            await db.MediaDeletionOutbox
                .Where(i => i.Id == itemId)
                .ExecuteUpdateAsync(s => s.SetProperty(i => i.NextAttemptAtUtc, utcNow.AddSeconds(-1)));
        });

        // 2. Second attempt succeeds -> becomes Completed and clears LastError
        var secondProcessed = await processor.ProcessDueBatchAsync();
        Assert.Equal(1, secondProcessed);
        Assert.Contains(storageKey, failingStorage.DeletedKeys);

        await fixture.ExecuteDbAsync(async db =>
        {
            var item = await db.MediaDeletionOutbox.AsNoTracking().SingleAsync(i => i.Id == itemId);
            Assert.Equal(MediaDeletionStatus.Completed, item.Status);
            Assert.Equal(2, item.AttemptCount);
            Assert.Null(item.LastError);
            Assert.NotNull(item.CompletedAtUtc);
        });

        // 3. Re-running processor is idempotent and does not re-process completed items
        var thirdProcessed = await processor.ProcessDueBatchAsync();
        Assert.Equal(0, thirdProcessed);
        Assert.Single(failingStorage.DeletedKeys);
    }

    private sealed class FailingThenSucceedingStorageService(int failuresRemaining) : IFileStorageService
    {
        private int _failuresRemaining = failuresRemaining;

        public List<string> DeletedKeys { get; } = [];

        public Task<StoredFileResult> SaveAsync(
            string categoryDirectory,
            Stream content,
            string canonicalExtension,
            CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();

        public Task<Stream?> OpenReadAsync(string storageKey, CancellationToken cancellationToken = default) =>
            Task.FromResult<Stream?>(null);

        public Task DeleteAsync(string storageKey, CancellationToken cancellationToken = default)
        {
            if (_failuresRemaining > 0)
            {
                _failuresRemaining--;
                throw new IOException("Simulated transient storage failure.");
            }

            DeletedKeys.Add(storageKey);
            return Task.CompletedTask;
        }
    }
}
