using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Implementations;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class NotificationDataLayerTests(PostgresTestFixture fixture)
{
    [Fact]
    public void NotificationTemplates_FormatsExactTurkishTextsAndGenitiveSuffixes()
    {
        var borrowNeed = NotificationTemplates.BorrowNeedCreated("Ayşe Yılmaz");
        Assert.Equal("Yeni ödünç talebi", borrowNeed.Title);
        Assert.Equal("Ayşe'nin bir ödünç talebi var.", borrowNeed.Body);

        var newMessage = NotificationTemplates.NewMessage("Mehmet Demir");
        Assert.Equal("Yeni mesajın var", newMessage.Title);
        Assert.Equal("Mehmet sana yeni bir mesaj gönderdi.", newMessage.Body);

        var newListing = NotificationTemplates.NewListing();
        Assert.Equal("Vefalaş'ta yeni ilanlar var!", newListing.Title);
        Assert.Equal("Yeni paylaşımları keşfetmek için hemen göz at.", newListing.Body);

        Assert.Equal("Burak'ın", NotificationTemplates.FormatTurkishGenitive("Burak"));
        Assert.Equal("Yusuf'un", NotificationTemplates.FormatTurkishGenitive("Yusuf"));
        Assert.Equal("Öykü'nün", NotificationTemplates.FormatTurkishGenitive("Öykü"));
        Assert.Equal("Ali'nin", NotificationTemplates.FormatTurkishGenitive("Ali"));
        Assert.Equal("Elif'in", NotificationTemplates.FormatTurkishGenitive("Elif"));
        Assert.Equal("Mustafa'nın", NotificationTemplates.FormatTurkishGenitive("Mustafa"));
    }

    [Fact]
    public void NotificationTemplates_TruncatesLongDynamicFieldsWithinDatabaseLimits()
    {
        var veryLongTitle = new string('X', 600);
        var approved = NotificationTemplates.BorrowRequestApproved(veryLongTitle);
        Assert.True(approved.Title.Length <= NotificationTemplates.MaxTitleLength);
        Assert.True(approved.Body.Length <= NotificationTemplates.MaxBodyLength);
        Assert.EndsWith("...", approved.Body);
    }

    [Fact]
    public async Task UserPushTokens_SupportsMultiDevicePerUserAndEnforcesUniqueToken()
    {
        var userA = await fixture.SeedUserAsync("Push Owner A");
        var userB = await fixture.SeedUserAsync("Push Owner B");

        var token1 = $"ExponentPushToken[{Guid.NewGuid():N}]";
        var token2 = $"ExponentPushToken[{Guid.NewGuid():N}]";

        await fixture.ExecuteDbAsync(async db =>
        {
            db.UserPushTokens.AddRange(
                new UserPushToken
                {
                    UserId = userA.Id,
                    ExpoPushToken = token1,
                    Platform = PushPlatform.Ios,
                    DeviceId = "ios-device-1",
                    DeviceName = "iPhone 15",
                    AppVersion = "1.0.0"
                },
                new UserPushToken
                {
                    UserId = userA.Id,
                    ExpoPushToken = token2,
                    Platform = PushPlatform.Android,
                    DeviceId = "android-device-2",
                    DeviceName = "Pixel 8",
                    AppVersion = "1.0.0"
                });
            await db.SaveChangesAsync();
        });

        var countForUserA = await fixture.ExecuteDbAsync(db =>
            db.UserPushTokens.CountAsync(t => t.UserId == userA.Id && t.IsActive));
        Assert.Equal(2, countForUserA);

        // Same ExpoPushToken cannot exist twice in user_push_tokens.
        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => fixture.ExecuteDbAsync(async db =>
        {
            db.UserPushTokens.Add(new UserPushToken
            {
                UserId = userB.Id,
                ExpoPushToken = token1,
                Platform = PushPlatform.Ios
            });
            await db.SaveChangesAsync();
        }));
        Assert.IsType<PostgresException>(ex.InnerException);
    }

    [Fact]
    public async Task UserNotificationPreferences_DefaultsEnabledAndEnforcesOnePerUser()
    {
        var user = await fixture.SeedUserAsync("Pref Student");

        await fixture.ExecuteDbAsync(async db =>
        {
            db.UserNotificationPreferences.Add(new UserNotificationPreference
            {
                UserId = user.Id
            });
            await db.SaveChangesAsync();
        });

        var saved = await fixture.ExecuteDbAsync(db =>
            db.UserNotificationPreferences.FirstAsync(p => p.UserId == user.Id));

        Assert.True(saved.PushEnabled);
        Assert.True(saved.NewMessageEnabled);
        Assert.True(saved.BorrowRequestEnabled);
        Assert.True(saved.NewListingEnabled);
        Assert.True(saved.ListingFavoritedEnabled);
        Assert.True(saved.SystemEnabled);

        var dupEx = await Assert.ThrowsAsync<DbUpdateException>(() => fixture.ExecuteDbAsync(async db =>
        {
            db.UserNotificationPreferences.Add(new UserNotificationPreference
            {
                UserId = user.Id
            });
            await db.SaveChangesAsync();
        }));
        Assert.IsType<PostgresException>(dupEx.InnerException);
    }

    [Fact]
    public async Task Notifications_DeduplicationKeyIsUniquePerUserAndAllowedAcrossUsers()
    {
        var userA = await fixture.SeedUserAsync("Dedup User A");
        var userB = await fixture.SeedUserAsync("Dedup User B");
        var listingId = Guid.NewGuid();
        var dedupKey = $"new-listing:{listingId:N}";

        await fixture.ExecuteDbAsync(async db =>
        {
            db.Notifications.AddRange(
                new Notification
                {
                    UserId = userA.Id,
                    Type = NotificationType.NewListing,
                    Title = "Vefalaş'ta yeni ilanlar var!",
                    Body = "Yeni paylaşımları keşfetmek için hemen göz at.",
                    ReferenceType = "Listing",
                    ReferenceId = listingId,
                    DeduplicationKey = dedupKey
                },
                new Notification
                {
                    UserId = userB.Id,
                    Type = NotificationType.NewListing,
                    Title = "Vefalaş'ta yeni ilanlar var!",
                    Body = "Yeni paylaşımları keşfetmek için hemen göz at.",
                    ReferenceType = "Listing",
                    ReferenceId = listingId,
                    DeduplicationKey = dedupKey
                });
            await db.SaveChangesAsync();
        });

        // Duplicate (UserId, DeduplicationKey) for the same user must be rejected by PostgreSQL.
        var dupEx = await Assert.ThrowsAsync<DbUpdateException>(() => fixture.ExecuteDbAsync(async db =>
        {
            db.Notifications.Add(new Notification
            {
                UserId = userA.Id,
                Type = NotificationType.NewListing,
                Title = "Vefalaş'ta yeni ilanlar var!",
                Body = "Yeni paylaşımları keşfetmek için hemen göz at.",
                ReferenceType = "Listing",
                ReferenceId = listingId,
                DeduplicationKey = dedupKey
            });
            await db.SaveChangesAsync();
        }));
        Assert.IsType<PostgresException>(dupEx.InnerException);
    }
}
