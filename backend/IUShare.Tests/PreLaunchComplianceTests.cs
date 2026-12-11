using System.Buffers.Binary;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using IUShare.API.Data;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Implementations;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class PreLaunchComplianceTests(PostgresTestFixture fixture)
{
    private const string GpsMarkerText = "GPS_LAT_41_01_LON_28_97";

    [Fact]
    public async Task ImageMetadataSanitizer_StripsExifGpsAndComments_AcrossJpegPngAndWebp()
    {
        // 1. JPEG with APP0 (JFIF), APP1 (EXIF/GPS), COM (comment), and SOS scan data
        var jpegBytes = BuildSyntheticJpegWithExif(GpsMarkerText);
        await using var jpegInput = new MemoryStream(jpegBytes);
        await using var jpegClean = await ImageMetadataSanitizer.StripMetadataAsync(jpegInput, "image/jpeg");
        var jpegCleanBytes = jpegClean.ToArray();

        Assert.DoesNotContain(GpsMarkerText, Encoding.ASCII.GetString(jpegCleanBytes));
        Assert.Equal(0xFF, jpegCleanBytes[0]);
        Assert.Equal(0xD8, jpegCleanBytes[1]); // SOI preserved
        Assert.Contains("JFIF", Encoding.ASCII.GetString(jpegCleanBytes)); // APP0 preserved

        // 2. PNG with IHDR, eXIf, tEXt, IDAT, IEND
        var pngBytes = BuildSyntheticPngWithMetadata(GpsMarkerText);
        await using var pngInput = new MemoryStream(pngBytes);
        await using var pngClean = await ImageMetadataSanitizer.StripMetadataAsync(pngInput, "image/png");
        var pngCleanBytes = pngClean.ToArray();

        var pngAscii = Encoding.ASCII.GetString(pngCleanBytes);
        Assert.DoesNotContain(GpsMarkerText, pngAscii);
        Assert.DoesNotContain("eXIf", pngAscii);
        Assert.DoesNotContain("tEXt", pngAscii);
        Assert.Contains("IHDR", pngAscii);
        Assert.Contains("IDAT", pngAscii);
        Assert.Contains("IEND", pngAscii);

        // 3. WebP with VP8X (EXIF+XMP flags), VP8 , EXIF, XMP
        var webpBytes = BuildSyntheticWebpWithMetadata(GpsMarkerText);
        await using var webpInput = new MemoryStream(webpBytes);
        await using var webpClean = await ImageMetadataSanitizer.StripMetadataAsync(webpInput, "image/webp");
        var webpCleanBytes = webpClean.ToArray();

        var webpAscii = Encoding.ASCII.GetString(webpCleanBytes);
        Assert.DoesNotContain(GpsMarkerText, webpAscii);
        Assert.DoesNotContain("EXIF", webpAscii);
        Assert.DoesNotContain("XMP ", webpAscii);
        Assert.Contains("VP8X", webpAscii);
        Assert.Contains("VP8 ", webpAscii);
        // VP8X flags at byte 20 must have EXIF (0x08) and XMP (0x04) bits cleared
        Assert.Equal(0, webpCleanBytes[20] & 0x0C);
        // RIFF size at offset 4 must equal total length - 8
        Assert.Equal((uint)(webpCleanBytes.Length - 8), BinaryPrimitives.ReadUInt32LittleEndian(webpCleanBytes.AsSpan(4, 4)));
    }

    [Fact]
    public async Task UploadAvatarAndListingImage_StripsExifGpsBeforePersistingToStorage()
    {
        var user = await fixture.SeedUserAsync("EXIF Test Öğrencisi");
        using var client = fixture.CreateClient(user.Id);

        var jpegWithGps = BuildSyntheticJpegWithExif(GpsMarkerText);

        // 1. Upload avatar
        using var avatarForm = new MultipartFormDataContent();
        var avatarContent = new ByteArrayContent(jpegWithGps);
        avatarContent.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        avatarForm.Add(avatarContent, "file", "avatar.jpg");

        var avatarResp = await client.PostAsync("/api/users/me/avatar", avatarForm);
        Assert.Equal(HttpStatusCode.OK, avatarResp.StatusCode);
        var profile = await avatarResp.Content.ReadFromJsonAsync<UserProfileDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(profile?.AvatarUrl);

        // 2. Create listing and upload listing image
        var listingResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "EXIF Temizleme Test İlanı",
            Description: "Açıklama",
            Category: ListingCategory.Electronics,
            Type: ListingType.Sale,
            Condition: ListingCondition.New,
            Price: 250m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Avcılar"));
        Assert.Equal(HttpStatusCode.Created, listingResp.StatusCode);
        var listing = await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(listing);

        using var listingForm = new MultipartFormDataContent();
        var listingImgContent = new ByteArrayContent(jpegWithGps);
        listingImgContent.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        listingForm.Add(listingImgContent, "file", "photo.jpg");

        var imgResp = await client.PostAsync($"/api/listings/{listing!.Id}/images/upload", listingForm);
        Assert.Equal(HttpStatusCode.Created, imgResp.StatusCode);

        // 3. Verify persisted files in storage have zero GPS/EXIF marker bytes
        string? listingStorageKey = null;
        await fixture.ExecuteDbAsync(async db =>
        {
            var img = await db.ListingImages.AsNoTracking().SingleAsync(i => i.ListingId == listing.Id);
            listingStorageKey = img.StorageKey;
        });

        Assert.True(MediaStoragePaths.TryExtractAvatarStorageKeyForUser(user.Id, profile!.AvatarUrl, out var avatarStorageKey));
        Assert.False(string.IsNullOrWhiteSpace(listingStorageKey));

        using var scope = fixture.Factory.Services.CreateScope();
        var storage = scope.ServiceProvider.GetRequiredService<IFileStorageService>();

        await using var storedAvatar = await storage.OpenReadAsync(avatarStorageKey);
        Assert.NotNull(storedAvatar);
        using var avatarMs = new MemoryStream();
        await storedAvatar!.CopyToAsync(avatarMs);
        Assert.DoesNotContain(GpsMarkerText, Encoding.ASCII.GetString(avatarMs.ToArray()));

        await using var storedListingImg = await storage.OpenReadAsync(listingStorageKey!);
        Assert.NotNull(storedListingImg);
        using var listingMs = new MemoryStream();
        await storedListingImg!.CopyToAsync(listingMs);
        Assert.DoesNotContain(GpsMarkerText, Encoding.ASCII.GetString(listingMs.ToArray()));
    }

    [Fact]
    public void PushOutboxProcessor_BuildMinimizedPushText_OmitsActorNamesAndListingTitles()
    {
        var msgNotif = new Notification
        {
            Type = NotificationType.NewMessage,
            Title = "Yeni mesajın var",
            Body = "Ahmet Yılmaz sana yeni bir mesaj gönderdi."
        };
        var (msgTitle, msgBody) = PushOutboxProcessor.BuildMinimizedPushText(msgNotif);
        Assert.DoesNotContain("Ahmet", msgTitle);
        Assert.DoesNotContain("Ahmet", msgBody);

        var borrowNotif = new Notification
        {
            Type = NotificationType.BorrowRequestReceived,
            Title = "Yeni kiralama talebi",
            Body = "Zeynep, \"MacBook Pro 14\" ilanın için kiralama talebi gönderdi."
        };
        var (borrowTitle, borrowBody) = PushOutboxProcessor.BuildMinimizedPushText(borrowNotif);
        Assert.DoesNotContain("Zeynep", borrowTitle);
        Assert.DoesNotContain("Zeynep", borrowBody);
        Assert.DoesNotContain("MacBook", borrowBody);
    }

    [Fact]
    public async Task RetentionCleanupProcessor_RespectsDryRun_DisabledDefaults_AndSelectiveCleanupRules()
    {
        var baseUtc = new DateTime(2026, 12, 11, 12, 0, 0, DateTimeKind.Utc);
        var owner = await fixture.SeedUserAsync("Retention Owner");
        var participant = await fixture.SeedUserAsync("Retention Participant");

        var listingId = Guid.CreateVersion7();
        var twoSidedOldConvId = Guid.CreateVersion7();
        var oneSidedConvId = Guid.CreateVersion7();
        var recentTwoSidedConvId = Guid.CreateVersion7();
        var oldMsgId = Guid.CreateVersion7();
        var oldAttachmentId = Guid.CreateVersion7();
        var oldStorageKey = $"messages/{twoSidedOldConvId:N}/old-attachment.png";

        var activeTokenId = Guid.CreateVersion7();
        var oldInactiveTokenId = Guid.CreateVersion7();
        var unreadNotifId = Guid.CreateVersion7();
        var oldReadNotifId = Guid.CreateVersion7();

        await fixture.ExecuteDbAsync(async db =>
        {
            db.Listings.Add(new Listing
            {
                Id = listingId,
                OwnerId = owner.Id,
                Title = "Retention Test İlanı",
                Description = "Test",
                Category = ListingCategory.BooksAndResources,
                Type = ListingType.Sale,
                Status = ListingStatus.Active,
                Condition = ListingCondition.New,
                Price = 50m,
                Currency = "TRY",
                IsFree = false,
                Location = "Beyazıt"
            });

            db.Conversations.AddRange(
                new Conversation
                {
                    Id = twoSidedOldConvId,
                    ListingId = listingId,
                    ListingOwnerId = owner.Id,
                    ParticipantUserId = participant.Id,
                    OwnerDeletedAtUtc = baseUtc.AddDays(-40),
                    ParticipantDeletedAtUtc = baseUtc.AddDays(-35)
                },
                new Conversation
                {
                    Id = oneSidedConvId,
                    ListingId = listingId,
                    ListingOwnerId = owner.Id,
                    ParticipantUserId = Guid.CreateVersion7() // replaced below
                });

            // Need a distinct participant for oneSidedConv and recentTwoSidedConv due to unique index (ListingId, ParticipantUserId)
            var p2 = new User
            {
                Id = Guid.CreateVersion7(),
                Email = $"ret.p2.{Guid.NewGuid():N}@ogr.iu.edu.tr",
                FullName = "P2",
                University = "İstanbul Üniversitesi",
                Role = UserRole.Student,
                IsEmailVerified = true,
                EmailVerifiedAtUtc = baseUtc,
                IsVerifiedStudent = true,
                IsActive = true
            };
            var p3 = new User
            {
                Id = Guid.CreateVersion7(),
                Email = $"ret.p3.{Guid.NewGuid():N}@ogr.iu.edu.tr",
                FullName = "P3",
                University = "İstanbul Üniversitesi",
                Role = UserRole.Student,
                IsEmailVerified = true,
                EmailVerifiedAtUtc = baseUtc,
                IsVerifiedStudent = true,
                IsActive = true
            };
            db.Users.AddRange(p2, p3);

            // Fix participant IDs on the second and add third conversation
            var oneSidedConv = db.ChangeTracker.Entries<Conversation>()
                .Select(e => e.Entity)
                .Single(c => c.Id == oneSidedConvId);
            oneSidedConv.ParticipantUserId = p2.Id;
            oneSidedConv.OwnerDeletedAtUtc = baseUtc.AddDays(-40);
            oneSidedConv.ParticipantDeletedAtUtc = null;

            db.Conversations.Add(new Conversation
            {
                Id = recentTwoSidedConvId,
                ListingId = listingId,
                ListingOwnerId = owner.Id,
                ParticipantUserId = p3.Id,
                OwnerDeletedAtUtc = baseUtc.AddDays(-5),
                ParticipantDeletedAtUtc = baseUtc.AddDays(-5)
            });

            db.Messages.Add(new Message
            {
                Id = oldMsgId,
                ConversationId = twoSidedOldConvId,
                SenderId = owner.Id,
                Content = "Eski mesaj",
                HasAttachments = true,
                CreatedAtUtc = baseUtc.AddDays(-45)
            });

            db.MessageAttachments.Add(new MessageAttachment
            {
                Id = oldAttachmentId,
                MessageId = oldMsgId,
                ConversationId = twoSidedOldConvId,
                UploaderId = owner.Id,
                StorageKey = oldStorageKey,
                OriginalFileName = "old.png",
                ContentType = "image/png",
                FileSizeBytes = 128,
                CreatedAtUtc = baseUtc.AddDays(-45)
            });

            db.UserPushTokens.AddRange(
                new UserPushToken
                {
                    Id = activeTokenId,
                    UserId = owner.Id,
                    ExpoPushToken = $"ExponentPushToken[active-{activeTokenId:N}]",
                    Platform = PushPlatform.Ios,
                    IsActive = true
                },
                new UserPushToken
                {
                    Id = oldInactiveTokenId,
                    UserId = owner.Id,
                    ExpoPushToken = $"ExponentPushToken[inactive-{oldInactiveTokenId:N}]",
                    Platform = PushPlatform.Ios,
                    IsActive = false,
                    InvalidatedAtUtc = baseUtc.AddDays(-40)
                });

            db.Notifications.AddRange(
                new Notification
                {
                    Id = unreadNotifId,
                    UserId = owner.Id,
                    Type = NotificationType.System,
                    Title = "Okunmamış",
                    Body = "Okunmamış bildirim",
                    IsRead = false,
                    CreatedAtUtc = baseUtc.AddDays(-120)
                },
                new Notification
                {
                    Id = oldReadNotifId,
                    UserId = owner.Id,
                    Type = NotificationType.System,
                    Title = "Okunmuş",
                    Body = "Eski okunmuş bildirim",
                    IsRead = true,
                    ReadAtUtc = baseUtc.AddDays(-100),
                    CreatedAtUtc = baseUtc.AddDays(-100)
                });

            await db.SaveChangesAsync();
        });

        var scopeFactory = fixture.Factory.Services.GetRequiredService<IServiceScopeFactory>();
        var fixedTime = new FixedTimeProvider(new DateTimeOffset(baseUtc, TimeSpan.Zero));

        // 1. DryRun = true -> deletes nothing even when category flags are enabled
        var dryRunProcessor = new RetentionCleanupProcessor(
            scopeFactory,
            fixedTime,
            Options.Create(new RetentionOptions
            {
                DryRun = true,
                TwoSidedDeletedConversationCleanupEnabled = true,
                TwoSidedDeletedConversationRetentionDays = 30,
                InactivePushTokenCleanupEnabled = true,
                InactivePushTokenRetentionDays = 30,
                ReadNotificationCleanupEnabled = true,
                ReadNotificationRetentionDays = 90
            }),
            NullLogger<RetentionCleanupProcessor>.Instance);

        var dryResult = await dryRunProcessor.PurgeEligibleDataAsync();
        Assert.True(dryResult.DryRun);
        Assert.Equal(0, dryResult.TotalPurged);

        // 2. DryRun = false + flags enabled -> purges only eligible records and preserves active/one-sided/recent
        var activeProcessor = new RetentionCleanupProcessor(
            scopeFactory,
            fixedTime,
            Options.Create(new RetentionOptions
            {
                DryRun = false,
                TwoSidedDeletedConversationCleanupEnabled = true,
                TwoSidedDeletedConversationRetentionDays = 30,
                InactivePushTokenCleanupEnabled = true,
                InactivePushTokenRetentionDays = 30,
                ReadNotificationCleanupEnabled = true,
                ReadNotificationRetentionDays = 90
            }),
            NullLogger<RetentionCleanupProcessor>.Instance);

        var result = await activeProcessor.PurgeEligibleDataAsync();
        Assert.False(result.DryRun);
        Assert.Equal(1, result.TwoSidedDeletedConversationsPurged);
        Assert.Equal(1, result.MediaOutboxItemsQueued);
        Assert.True(result.InactivePushTokensPurged >= 1);
        Assert.True(result.ReadNotificationsPurged >= 1);

        await fixture.ExecuteDbAsync(async db =>
        {
            Assert.False(await db.Conversations.AnyAsync(c => c.Id == twoSidedOldConvId));
            Assert.True(await db.Conversations.AnyAsync(c => c.Id == oneSidedConvId));
            Assert.True(await db.Conversations.AnyAsync(c => c.Id == recentTwoSidedConvId));
            Assert.False(await db.Messages.AnyAsync(m => m.Id == oldMsgId));
            Assert.False(await db.MessageAttachments.AnyAsync(a => a.Id == oldAttachmentId));
            Assert.True(await db.MediaDeletionOutbox.AnyAsync(m => m.StorageKey == oldStorageKey));

            Assert.True(await db.UserPushTokens.AnyAsync(t => t.Id == activeTokenId));
            Assert.False(await db.UserPushTokens.AnyAsync(t => t.Id == oldInactiveTokenId));

            Assert.True(await db.Notifications.AnyAsync(n => n.Id == unreadNotifId));
            Assert.False(await db.Notifications.AnyAsync(n => n.Id == oldReadNotifId));

            // Cleanup queued outbox item so subsequent tests in collection are unaffected
            await db.MediaDeletionOutbox
                .Where(m => m.StorageKey == oldStorageKey)
                .ExecuteDeleteAsync();
        });
    }

    private static byte[] BuildSyntheticJpegWithExif(string markerPayload)
    {
        var payloadBytes = Encoding.ASCII.GetBytes(markerPayload);
        using var ms = new MemoryStream();
        ms.Write([0xFF, 0xD8]); // SOI
        // APP0 JFIF
        byte[] app0 = [0xFF, 0xE0, 0x00, 0x07, (byte)'J', (byte)'F', (byte)'I', (byte)'F', 0x00];
        ms.Write(app0);
        // APP1 EXIF with GPS marker
        ms.Write([0xFF, 0xE1]);
        var app1Len = (ushort)(2 + payloadBytes.Length);
        ms.Write([(byte)(app1Len >> 8), (byte)(app1Len & 0xFF)]);
        ms.Write(payloadBytes);
        // SOS + dummy scan + EOI
        ms.Write([0xFF, 0xDA, 0x00, 0x04, 0x01, 0x02, 0xFF, 0xD9]);
        return ms.ToArray();
    }

    private static byte[] BuildSyntheticPngWithMetadata(string markerPayload)
    {
        using var ms = new MemoryStream();
        ms.Write([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
        WritePngChunk(ms, "IHDR", new byte[13]);
        WritePngChunk(ms, "eXIf", Encoding.ASCII.GetBytes(markerPayload));
        WritePngChunk(ms, "tEXt", Encoding.ASCII.GetBytes($"Comment\0{markerPayload}"));
        WritePngChunk(ms, "IDAT", [0x78, 0x9C, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]);
        WritePngChunk(ms, "IEND", []);
        return ms.ToArray();
    }

    private static void WritePngChunk(Stream ms, string type, byte[] data)
    {
        Span<byte> lenBytes = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32BigEndian(lenBytes, (uint)data.Length);
        ms.Write(lenBytes);
        ms.Write(Encoding.ASCII.GetBytes(type));
        ms.Write(data);
        ms.Write([0x00, 0x00, 0x00, 0x00]); // dummy CRC for synthetic chunk test
    }

    private static byte[] BuildSyntheticWebpWithMetadata(string markerPayload)
    {
        using var body = new MemoryStream();
        // VP8X (10 bytes, flags = 0x0C -> EXIF + XMP)
        WriteWebpChunk(body, "VP8X", [0x0C, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
        WriteWebpChunk(body, "VP8 ", [0x01, 0x02, 0x03, 0x04]);
        WriteWebpChunk(body, "EXIF", Encoding.ASCII.GetBytes(markerPayload));
        WriteWebpChunk(body, "XMP ", Encoding.ASCII.GetBytes(markerPayload));

        var bodyBytes = body.ToArray();
        using var ms = new MemoryStream();
        ms.Write("RIFF"u8);
        Span<byte> riffSize = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32LittleEndian(riffSize, (uint)(4 + bodyBytes.Length));
        ms.Write(riffSize);
        ms.Write("WEBP"u8);
        ms.Write(bodyBytes);
        return ms.ToArray();
    }

    private static void WriteWebpChunk(Stream ms, string fourCc, byte[] data)
    {
        ms.Write(Encoding.ASCII.GetBytes(fourCc));
        Span<byte> sizeBytes = stackalloc byte[4];
        BinaryPrimitives.WriteUInt32LittleEndian(sizeBytes, (uint)data.Length);
        ms.Write(sizeBytes);
        ms.Write(data);
        if ((data.Length & 1) == 1)
        {
            ms.WriteByte(0x00);
        }
    }

    private sealed class FixedTimeProvider(DateTimeOffset utcNow) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => utcNow;
    }
}
