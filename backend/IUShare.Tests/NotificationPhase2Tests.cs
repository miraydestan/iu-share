using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Serialization;
using IUShare.API.Data;
using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Messaging;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Hubs;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using IUShare.Tests.Infrastructure;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class NotificationPhase2Tests(PostgresTestFixture fixture)
{
    private sealed class FakeExpoPushClient : IExpoPushClient
    {
        public List<IReadOnlyList<ExpoPushMessage>> SentBatches { get; } = [];
        public Func<IReadOnlyList<ExpoPushMessage>, IReadOnlyList<ExpoPushTicket>>? SendHandler { get; set; }
        public Func<IReadOnlyList<string>, IReadOnlyDictionary<string, ExpoPushReceipt>>? ReceiptHandler { get; set; }

        public Task<IReadOnlyList<ExpoPushTicket>> SendAsync(
            IReadOnlyList<ExpoPushMessage> messages,
            CancellationToken cancellationToken = default)
        {
            SentBatches.Add(messages);
            if (SendHandler is not null)
            {
                return Task.FromResult(SendHandler(messages));
            }

            var tickets = messages
                .Select((_, idx) => new ExpoPushTicket("ok", $"ticket-{SentBatches.Count}-{idx}", null, null))
                .ToList();
            return Task.FromResult<IReadOnlyList<ExpoPushTicket>>(tickets);
        }

        public Task<IReadOnlyDictionary<string, ExpoPushReceipt>> GetReceiptsAsync(
            IReadOnlyList<string> ticketIds,
            CancellationToken cancellationToken = default)
        {
            if (ReceiptHandler is not null)
            {
                return Task.FromResult(ReceiptHandler(ticketIds));
            }

            var result = ticketIds.ToDictionary(id => id, _ => new ExpoPushReceipt("ok", null, null));
            return Task.FromResult<IReadOnlyDictionary<string, ExpoPushReceipt>>(result);
        }
    }

    [Fact]
    public async Task PushTokensAndPreferences_EnforceAuthenticationAndStrictOwnership()
    {
        var userA = await fixture.SeedUserAsync("Token Owner A");
        var userB = await fixture.SeedUserAsync("Token Outsider B");

        using var anonClient = fixture.CreateClient();
        using var clientA = fixture.CreateClient(userA.Id);
        using var clientB = fixture.CreateClient(userB.Id);

        // Anonymous requests rejected with 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/notifications/push-tokens")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/notifications/preferences")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await anonClient.PutAsJsonAsync("/api/notifications/push-tokens", new RegisterPushTokenRequest("ExponentPushToken[anon123456]", PushPlatform.Android))).StatusCode);

        // Invalid token format rejected with 400
        var invalidResp = await clientA.PutAsJsonAsync(
            "/api/notifications/push-tokens",
            new RegisterPushTokenRequest("not-an-expo-token", PushPlatform.Ios));
        Assert.Equal(HttpStatusCode.BadRequest, invalidResp.StatusCode);

        // Multi-device registration for User A
        var tokenA1 = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var tokenA2 = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var reg1 = await (await clientA.PutAsJsonAsync(
            "/api/notifications/push-tokens",
            new RegisterPushTokenRequest(tokenA1, PushPlatform.Ios, "dev-1", "iPhone 15", "1.0.0")))
            .Content.ReadFromJsonAsync<PushTokenDto>(PostgresTestFixture.JsonOptions);
        var reg2 = await (await clientA.PutAsJsonAsync(
            "/api/notifications/push-tokens",
            new RegisterPushTokenRequest(tokenA2, PushPlatform.Android, "dev-2", "Pixel 8", "1.0.0")))
            .Content.ReadFromJsonAsync<PushTokenDto>(PostgresTestFixture.JsonOptions);

        Assert.NotNull(reg1);
        Assert.NotNull(reg2);

        var listA = await clientA.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Equal(2, listA!.Count);

        // User B cannot delete User A's token by ID (returns 404 and leaves token intact)
        var crossDeleteResp = await clientB.DeleteAsync($"/api/notifications/push-tokens/{reg1!.Id}");
        Assert.Equal(HttpStatusCode.NotFound, crossDeleteResp.StatusCode);

        // User B cannot unregister User A's token by value
        var crossUnregResp = await clientB.PostAsJsonAsync(
            "/api/notifications/push-tokens/unregister",
            new UnregisterPushTokenRequest(tokenA1));
        Assert.Equal(HttpStatusCode.NoContent, crossUnregResp.StatusCode);
        var listAAfterCross = await clientA.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Equal(2, listAAfterCross!.Count);

        // Account switch on same physical device transfers ownership of tokenA1 to User B
        var takeoverResp = await clientB.PutAsJsonAsync(
            "/api/notifications/push-tokens",
            new RegisterPushTokenRequest(tokenA1, PushPlatform.Ios, "dev-1", "iPhone 15", "1.0.0"));
        Assert.Equal(HttpStatusCode.OK, takeoverResp.StatusCode);

        var listAAfterTakeover = await clientA.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        var listBAfterTakeover = await clientB.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Single(listAAfterTakeover!);
        Assert.Single(listBAfterTakeover!);
        Assert.Equal(tokenA2, listAAfterTakeover![0].ExpoPushToken);
        Assert.Equal(tokenA1, listBAfterTakeover![0].ExpoPushToken);

        // Preferences default to true and persist updates per user
        var prefsA = await clientA.GetFromJsonAsync<NotificationPreferencesDto>("/api/notifications/preferences", PostgresTestFixture.JsonOptions);
        Assert.True(prefsA!.PushEnabled);
        Assert.True(prefsA.NewListingEnabled);

        var updatePrefsResp = await clientA.PutAsJsonAsync(
            "/api/notifications/preferences",
            new UpdateNotificationPreferencesRequest(
                PushEnabled: false,
                NewMessageEnabled: true,
                BorrowRequestEnabled: true,
                NewListingEnabled: false,
                ListingFavoritedEnabled: true,
                SystemEnabled: true));
        Assert.Equal(HttpStatusCode.OK, updatePrefsResp.StatusCode);
        var updatedPrefsA = await updatePrefsResp.Content.ReadFromJsonAsync<NotificationPreferencesDto>(PostgresTestFixture.JsonOptions);
        Assert.False(updatedPrefsA!.PushEnabled);
        Assert.False(updatedPrefsA.NewListingEnabled);

        var prefsB = await clientB.GetFromJsonAsync<NotificationPreferencesDto>("/api/notifications/preferences", PostgresTestFixture.JsonOptions);
        Assert.True(prefsB!.PushEnabled);
        Assert.True(prefsB.NewListingEnabled);
    }

    [Fact]
    public async Task NewListingAndBorrowNeed_FanoutInBatches_NotifiesOtherActiveUsersRespectsPreferencesAndNeverSelfNotifies()
    {
        var fakeExpo = new FakeExpoPushClient();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["NotificationDelivery:WorkerEnabled"] = "false",
                ["NotificationDelivery:FanoutBatchSize"] = "10",
                ["ExpoPush:Enabled"] = "true"
            },
            configureTestServices: services =>
            {
                services.RemoveAll<IExpoPushClient>();
                services.AddSingleton<IExpoPushClient>(fakeExpo);
            });

        var owner = await fixture.SeedUserAsync("Ayşe Yılmaz");
        var active1 = await fixture.SeedUserAsync("Active Student 1");
        var active2 = await fixture.SeedUserAsync("Active Student 2");
        var optOutUser = await fixture.SeedUserAsync("OptOut Student");
        var inactiveUser = await fixture.SeedUserAsync("Inactive Student", isActive: false);
        // Seed extra active users so total active recipients > FanoutBatchSize (10) to exercise keyset pagination.
        for (var i = 3; i <= 12; i++)
        {
            await fixture.SeedUserAsync($"Batch Student {i}");
        }

        using var ownerClient = factory.CreateClient();
        ownerClient.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, owner.Id.ToString());
        using var active1Client = factory.CreateClient();
        active1Client.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, active1.Id.ToString());
        using var active2Client = factory.CreateClient();
        active2Client.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, active2.Id.ToString());
        using var optOutClient = factory.CreateClient();
        optOutClient.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, optOutUser.Id.ToString());

        // optOutUser disables NewListingEnabled (keeps BorrowRequestEnabled = true)
        await optOutClient.PutAsJsonAsync(
            "/api/notifications/preferences",
            new UpdateNotificationPreferencesRequest(true, true, true, false, true, true));

        // 1. Create a Sale listing -> stages NewListing fanout job
        var saleResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Calculus Textbook", "Clean copy", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 150m, "TRY", false, null, null, null, "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, saleResp.StatusCode);
        var saleListing = (await saleResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // 2. Create a BorrowNeed listing -> stages BorrowNeedCreated fanout job
        var needResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Hesap Makinesi İhtiyacı", "Sınav için 2 gün lazım", ListingCategory.Electronics, ListingType.BorrowNeed,
            null, null, "TRY", true, null, "2 gün", 2, "Avcılar"));
        Assert.Equal(HttpStatusCode.Created, needResp.StatusCode);
        var needListing = (await needResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Drain fan-out batches deterministically (FanoutBatchSize=2 forces multiple batches)
        var fanoutProcessor = factory.Services.GetRequiredService<NotificationFanoutProcessor>();
        var guard = 0;
        while (await fanoutProcessor.ProcessNextBatchAsync() && guard++ < 50)
        {
        }

        // Owner never notified for own listings
        var ownerNotifs = await ownerClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.DoesNotContain(ownerNotifs!.Items, n => n.ReferenceId == saleListing.Id || n.ReferenceId == needListing.Id);

        // Inactive user never notified
        var inactiveCount = await fixture.ExecuteDbAsync(db =>
            db.Notifications.CountAsync(n => n.UserId == inactiveUser.Id && (n.ReferenceId == saleListing.Id || n.ReferenceId == needListing.Id)));
        Assert.Equal(0, inactiveCount);

        // Active1 & Active2 received BOTH NewListing and BorrowNeedCreated with exact Turkish texts
        var notifs1 = await active1Client.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        var saleNotif1 = Assert.Single(notifs1!.Items, n => n.ReferenceId == saleListing.Id);
        Assert.Equal(NotificationType.NewListing, saleNotif1.Type);
        Assert.Equal("Listing", saleNotif1.ReferenceType);
        Assert.Equal("Vefalaş'ta yeni ilanlar var!", saleNotif1.Title);
        Assert.Equal("Yeni paylaşımları keşfetmek için hemen göz at.", saleNotif1.Body);

        var needNotif1 = Assert.Single(notifs1.Items, n => n.ReferenceId == needListing.Id);
        Assert.Equal(NotificationType.BorrowNeedCreated, needNotif1.Type);
        Assert.Equal("BorrowNeed", needNotif1.ReferenceType);
        Assert.Equal("Yeni ödünç talebi", needNotif1.Title);
        Assert.Equal("Ayşe'nin bir ödünç talebi var.", needNotif1.Body);

        // OptOutUser skipped NewListing, but received BorrowNeedCreated
        var notifsOptOut = await optOutClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.DoesNotContain(notifsOptOut!.Items, n => n.ReferenceId == saleListing.Id);
        Assert.Contains(notifsOptOut.Items, n => n.ReferenceId == needListing.Id && n.Type == NotificationType.BorrowNeedCreated);
    }

    [Fact]
    public async Task OutboxProcessor_RetriesTransientErrorsIdempotently_DeactivatesDeviceNotRegistered_AndRespectsPushEnabled()
    {
        var fakeExpo = new FakeExpoPushClient();
        await using var factory = fixture.CreateFactoryForEnvironment(
            "Testing",
            devIdentityEnabled: true,
            extraConfigOverrides: new Dictionary<string, string?>
            {
                ["NotificationDelivery:WorkerEnabled"] = "false",
                ["NotificationDelivery:RetryBaseSeconds"] = "1",
                ["NotificationDelivery:ReceiptDelayMinutes"] = "0",
                ["ExpoPush:Enabled"] = "true"
            },
            configureTestServices: services =>
            {
                services.RemoveAll<IExpoPushClient>();
                services.AddSingleton<IExpoPushClient>(fakeExpo);
            });

        var sender = await fixture.SeedUserAsync("Mehmet Kaya");
        var recipient = await fixture.SeedUserAsync("Recipient Student");

        using var senderClient = factory.CreateClient();
        senderClient.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, sender.Id.ToString());
        using var recipientClient = factory.CreateClient();
        recipientClient.DefaultRequestHeaders.Add(DevelopmentCurrentUserContext.DevUserIdHeaderName, recipient.Id.ToString());

        var goodToken = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var staleTicketToken = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var staleReceiptToken = $"ExponentPushToken[{Guid.NewGuid():N}]";

        await recipientClient.PutAsJsonAsync("/api/notifications/push-tokens", new RegisterPushTokenRequest(goodToken, PushPlatform.Ios, "d-good"));
        await recipientClient.PutAsJsonAsync("/api/notifications/push-tokens", new RegisterPushTokenRequest(staleTicketToken, PushPlatform.Android, "d-stale-ticket"));
        await recipientClient.PutAsJsonAsync("/api/notifications/push-tokens", new RegisterPushTokenRequest(staleReceiptToken, PushPlatform.Android, "d-stale-receipt"));

        // Create listing & conversation -> send message from Mehmet to Recipient
        var listing = (await (await recipientClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Notlar", "İktisat notları", ListingCategory.LectureNotes, ListingType.Sale,
            ListingCondition.New, null, "TRY", true, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
        var conv = (await (await senderClient.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        // Simulate partial transient failure on attempt 1:
        // - goodToken: ok (ticket-good)
        // - staleTicketToken: DeviceNotRegistered immediately on ticket
        // - staleReceiptToken: MessageRateExceeded (transient -> should retry ONLY this token!)
        var attempt = 0;
        fakeExpo.SendHandler = batch =>
        {
            attempt++;
            if (attempt == 1)
            {
                return batch.Select(m =>
                {
                    if (m.To == goodToken) return new ExpoPushTicket("ok", "ticket-good", null, null);
                    if (m.To == staleTicketToken) return new ExpoPushTicket("error", null, "DeviceNotRegistered", "Unregistered");
                    return new ExpoPushTicket("error", null, "MessageRateExceeded", "Slow down");
                }).ToList();
            }

            return batch.Select(m => new ExpoPushTicket("ok", $"ticket-retry-{m.To[^6..]}", null, null)).ToList();
        };

        fakeExpo.ReceiptHandler = ticketIds =>
        {
            var dict = new Dictionary<string, ExpoPushReceipt>();
            foreach (var id in ticketIds)
            {
                dict[id] = id == "ticket-good"
                    ? new ExpoPushReceipt("ok", null, null)
                    : new ExpoPushReceipt("error", "DeviceNotRegistered", "Device unregistered later");
            }
            return dict;
        };

        var msgResp = await senderClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Selam, notlar duruyor mu?", null));
        Assert.Equal(HttpStatusCode.Created, msgResp.StatusCode);

        var outboxProcessor = factory.Services.GetRequiredService<PushOutboxProcessor>();
        await outboxProcessor.ProcessBatchAsync();

        // staleTicketToken must already be deactivated; goodToken & staleReceiptToken still active
        var activeAfterAttempt1 = await recipientClient.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Equal(2, activeAfterAttempt1!.Count);
        Assert.DoesNotContain(activeAfterAttempt1, t => t.ExpoPushToken == staleTicketToken);

        // Force NextAttemptAtUtc <= now for deterministic retry test
        await fixture.ExecuteDbAsync(async db =>
        {
            await db.PushOutbox
                .Where(m => m.UserId == recipient.Id && m.Status == PushOutboxStatus.Pending)
                .ExecuteUpdateAsync(s => s.SetProperty(m => m.NextAttemptAtUtc, DateTime.UtcNow.AddSeconds(-5)));
        });

        await outboxProcessor.ProcessBatchAsync();

        // Retry batch MUST contain ONLY staleReceiptToken (idempotent: goodToken & staleTicketToken not re-sent!)
        Assert.Equal(2, fakeExpo.SentBatches.Count);
        var retryBatch = fakeExpo.SentBatches[1];
        Assert.Single(retryBatch);
        Assert.Equal(staleReceiptToken, retryBatch[0].To);

        // Process receipts -> staleReceiptToken deactivated, goodToken delivered
        await outboxProcessor.ProcessReceiptsAsync();

        var activeAfterReceipts = await recipientClient.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Single(activeAfterReceipts!);
        Assert.Equal(goodToken, activeAfterReceipts![0].ExpoPushToken);

        // Now disable PushEnabled and send another message -> notification stored in DB, zero Expo calls
        await recipientClient.PutAsJsonAsync(
            "/api/notifications/preferences",
            new UpdateNotificationPreferencesRequest(false, true, true, true, true, true));

        var batchCountBeforeMute = fakeExpo.SentBatches.Count;
        await senderClient.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("İkinci mesaj", null));
        await outboxProcessor.ProcessBatchAsync();

        Assert.Equal(batchCountBeforeMute, fakeExpo.SentBatches.Count);
        var recipientNotifs = await recipientClient.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Equal(2, recipientNotifs!.TotalCount);

        // Reading conversation marks NewMessage notifications as read
        await recipientClient.PostAsync($"/api/conversations/{conv.Id}/read", null);
        var unreadAfterRead = await recipientClient.GetFromJsonAsync<NotificationUnreadCountDto>("/api/notifications/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Equal(0, unreadAfterRead!.UnreadCount);
    }

    [Fact]
    public async Task SignalR_PublishesNotificationReceivedAndUnreadCount_WithoutBreakingPhase5ReceiveMessage()
    {
        // Register/verify via Auth API to get real JWT tokens for SignalR HubConnection
        using var apiClient = fixture.CreateClient();
        var ownerToken = await IssueJwtAsync(apiClient, "SignalR Notif Owner");
        var buyerToken = await IssueJwtAsync(apiClient, "Mehmet SignalR");

        using var ownerHttp = fixture.CreateAuthenticatedClient(ownerToken);
        using var buyerHttp = fixture.CreateAuthenticatedClient(buyerToken);

        var listing = (await (await ownerHttp.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "SignalR Masa Lambası", "Çalışma lambası", ListingCategory.HomeAndDorm, ListingType.Sale,
            ListingCondition.New, 200m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var conv = (await (await buyerHttp.PostAsJsonAsync("/api/conversations", new CreateConversationRequest(listing.Id)))
            .Content.ReadFromJsonAsync<ConversationDto>(PostgresTestFixture.JsonOptions))!;

        var receivedMessages = new ConcurrentQueue<MessageDto>();
        var receivedNotifications = new ConcurrentQueue<NotificationReceivedEventDto>();
        var unreadUpdates = new ConcurrentQueue<NotificationUnreadCountDto>();

        var hubUri = new Uri(fixture.Factory.Server.BaseAddress, ChatHub.HubRoute);
        await using var ownerHub = new HubConnectionBuilder()
            .WithUrl(hubUri, options =>
            {
                options.AccessTokenProvider = () => Task.FromResult<string?>(ownerToken);
                options.HttpMessageHandlerFactory = _ => fixture.Factory.Server.CreateHandler();
            })
            .AddJsonProtocol(options =>
            {
                options.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter());
            })
            .Build();

        ownerHub.On<MessageDto>(ChatHub.ReceiveMessageEvent, m => receivedMessages.Enqueue(m));
        ownerHub.On<NotificationReceivedEventDto>(NotificationHubEvents.NotificationReceived, n => receivedNotifications.Enqueue(n));
        ownerHub.On<NotificationUnreadCountDto>(NotificationHubEvents.NotificationUnreadCountUpdated, u => unreadUpdates.Enqueue(u));

        await ownerHub.StartAsync();

        var msgResp = await buyerHttp.PostAsJsonAsync(
            $"/api/conversations/{conv.Id}/messages",
            new SendMessageRequest("Merhaba, lamba hâlâ satılık mı?", null));
        Assert.Equal(HttpStatusCode.Created, msgResp.StatusCode);

        var deadline = DateTime.UtcNow.AddSeconds(5);
        while (DateTime.UtcNow < deadline && (receivedMessages.IsEmpty || receivedNotifications.IsEmpty))
        {
            await Task.Delay(50);
        }

        Assert.True(receivedMessages.TryDequeue(out var chatMsg));
        Assert.Equal("Merhaba, lamba hâlâ satılık mı?", chatMsg!.Content);

        Assert.True(receivedNotifications.TryDequeue(out var notifEvt));
        Assert.Equal(NotificationType.NewMessage, notifEvt!.Notification.Type);
        Assert.Equal("Yeni mesajın var", notifEvt.Notification.Title);
        Assert.Equal("Mehmet sana yeni bir mesaj gönderdi.", notifEvt.Notification.Body);
        Assert.True(notifEvt.UnreadCount >= 1);

        // Marking conversation as read emits NotificationUnreadCountUpdated(0)
        await ownerHttp.PostAsync($"/api/conversations/{conv.Id}/read", null);
        deadline = DateTime.UtcNow.AddSeconds(5);
        while (DateTime.UtcNow < deadline && unreadUpdates.IsEmpty)
        {
            await Task.Delay(50);
        }

        Assert.True(unreadUpdates.TryDequeue(out var unreadEvt));
        Assert.Equal(0, unreadEvt!.UnreadCount);
    }

    [Fact]
    public async Task DeleteAllNotifications_DeletesOnlyCallersNotificationsPreservesTokensAndResetsUnreadCount()
    {
        var userA = await fixture.SeedUserAsync("Bulk Delete Owner");
        var userB = await fixture.SeedUserAsync("Other User Preserved");

        using var anonClient = fixture.CreateClient();
        using var clientA = fixture.CreateClient(userA.Id);
        using var clientB = fixture.CreateClient(userB.Id);

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.DeleteAsync("/api/notifications")).StatusCode);

        var tokenA = $"ExponentPushToken[{Guid.NewGuid():N}]";
        await clientA.PutAsJsonAsync(
            "/api/notifications/push-tokens",
            new RegisterPushTokenRequest(tokenA, PushPlatform.Android, "dev-bulk-1", "Pixel 8", "1.0.0"));

        await using (var scope = fixture.Factory.Services.CreateAsyncScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            db.Notifications.AddRange(
                new Notification
                {
                    UserId = userA.Id,
                    Type = NotificationType.NewMessage,
                    Title = "A1",
                    Body = "Unread A1",
                    IsRead = false,
                    CreatedAtUtc = DateTime.UtcNow.AddMinutes(-3)
                },
                new Notification
                {
                    UserId = userA.Id,
                    Type = NotificationType.NewListing,
                    Title = "A2",
                    Body = "Read A2",
                    IsRead = true,
                    ReadAtUtc = DateTime.UtcNow.AddMinutes(-1),
                    CreatedAtUtc = DateTime.UtcNow.AddMinutes(-2)
                },
                new Notification
                {
                    UserId = userA.Id,
                    Type = NotificationType.System,
                    Title = "A3",
                    Body = "Unread A3",
                    IsRead = false,
                    CreatedAtUtc = DateTime.UtcNow.AddMinutes(-1)
                },
                new Notification
                {
                    UserId = userB.Id,
                    Type = NotificationType.NewMessage,
                    Title = "B1",
                    Body = "Unread B1",
                    IsRead = false,
                    CreatedAtUtc = DateTime.UtcNow
                });
            await db.SaveChangesAsync();
        }

        var deleteResp = await clientA.DeleteAsync("/api/notifications");
        Assert.Equal(HttpStatusCode.OK, deleteResp.StatusCode);
        var deleteResult = await deleteResp.Content.ReadFromJsonAsync<DeleteAllNotificationsDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(deleteResult);
        Assert.Equal(3, deleteResult!.DeletedCount);

        var listA = await clientA.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications?page=1&pageSize=20", PostgresTestFixture.JsonOptions);
        var unreadA = await clientA.GetFromJsonAsync<NotificationUnreadCountDto>("/api/notifications/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Empty(listA!.Items);
        Assert.Equal(0, unreadA!.UnreadCount);

        // User B's notifications and unread count remain untouched
        var listB = await clientB.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications?page=1&pageSize=20", PostgresTestFixture.JsonOptions);
        var unreadB = await clientB.GetFromJsonAsync<NotificationUnreadCountDto>("/api/notifications/unread-count", PostgresTestFixture.JsonOptions);
        Assert.Single(listB!.Items);
        Assert.Equal(1, unreadB!.UnreadCount);

        // User A's push token remains active
        var tokensA = await clientA.GetFromJsonAsync<List<PushTokenDto>>("/api/notifications/push-tokens", PostgresTestFixture.JsonOptions);
        Assert.Single(tokensA!);
        Assert.Equal(tokenA, tokensA![0].ExpoPushToken);

        // Calling DELETE /api/notifications on an empty list succeeds idempotently with DeletedCount = 0
        var emptyDeleteResp = await clientA.DeleteAsync("/api/notifications");
        Assert.Equal(HttpStatusCode.OK, emptyDeleteResp.StatusCode);
        var emptyDeleteResult = await emptyDeleteResp.Content.ReadFromJsonAsync<DeleteAllNotificationsDto>(PostgresTestFixture.JsonOptions);
        Assert.Equal(0, emptyDeleteResult!.DeletedCount);
    }

    private async Task<string> IssueJwtAsync(HttpClient client, string fullName)
    {
        var password = "StrongTestPassword!123";
        var registerEmail = $"sig_{Guid.NewGuid():N}@ogr.iu.edu.tr";

        await client.PostAsJsonAsync("/api/auth/register", new RegisterRequest(
            fullName,
            registerEmail,
            password,
            "İktisat Fakültesi",
            "YBS",
            "3. Sınıf",
            "1.0",
            "2000-01-15"));

        var code = fixture.EmailSender.ExtractLatestSixDigitCode(registerEmail);
        await client.PostAsJsonAsync("/api/auth/verify-email", new VerifyEmailRequest(registerEmail, code));

        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(registerEmail, password, "TestDevice"));
        var tokens = await loginResp.Content.ReadFromJsonAsync<AuthTokenResponseDto>(PostgresTestFixture.JsonOptions);
        return tokens!.AccessToken;
    }
}
