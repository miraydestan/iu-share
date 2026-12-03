using System.Net;
using System.Net.Http.Json;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class ListingTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task CreateListing_ValidatesSaleRentAndBorrowNeedRules()
    {
        var owner = await fixture.SeedUserAsync("Listing Validation Owner");
        using var client = fixture.CreateClient(owner.Id);

        // 1. Negative price on Sale -> 400
        var negativePriceResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Invalid Book",
            Description: "Negative price test",
            Category: ListingCategory.BooksAndResources,
            Type: ListingType.Sale,
            Condition: ListingCondition.Used,
            Price: -10m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.BadRequest, negativePriceResp.StatusCode);

        // 2. Free Sale with non-null price -> 400 (canonical free price must be null)
        var freeWithPriceResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Free Notes",
            Description: "Free item must have null price",
            Category: ListingCategory.LectureNotes,
            Type: ListingType.Sale,
            Condition: ListingCondition.New,
            Price: 0m,
            Currency: "TRY",
            IsFree: true,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.BadRequest, freeWithPriceResp.StatusCode);

        // 3. Rent without RentalPeriod -> 400
        var rentWithoutPeriodResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Drawing Tablet",
            Description: "Missing rental period",
            Category: ListingCategory.Electronics,
            Type: ListingType.Rent,
            Condition: ListingCondition.New,
            Price: 80m,
            Currency: "TRY",
            IsFree: false,
            RentalPeriod: null,
            DurationText: "1 hafta",
            DurationDays: 7,
            Location: "Avcılar"));
        Assert.Equal(HttpStatusCode.BadRequest, rentWithoutPeriodResp.StatusCode);

        // 4. BorrowNeed with Condition or Price -> 400
        var invalidBorrowNeedResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Need Laptop",
            Description: "Need for finals",
            Category: ListingCategory.Electronics,
            Type: ListingType.BorrowNeed,
            Condition: ListingCondition.Used,
            Price: 50m,
            Currency: "TRY",
            IsFree: true,
            RentalPeriod: null,
            DurationText: "2 gün",
            DurationDays: 2,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.BadRequest, invalidBorrowNeedResp.StatusCode);

        // 5. Valid Free Sale -> 201
        var validFreeSaleResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            Title: "Hukuk Notları",
            Description: "Ücretsiz ders notları",
            Category: ListingCategory.LectureNotes,
            Type: ListingType.Sale,
            Condition: ListingCondition.New,
            Price: null,
            Currency: "TRY",
            IsFree: true,
            RentalPeriod: null,
            DurationText: null,
            DurationDays: null,
            Location: "Beyazıt"));
        Assert.Equal(HttpStatusCode.Created, validFreeSaleResp.StatusCode);
        var created = await validFreeSaleResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions);
        Assert.NotNull(created);
        Assert.True(created.IsFree);
        Assert.Null(created.Price);
        Assert.Equal(owner.Id, created.OwnerId);
    }

    [Fact]
    public async Task Listings_SearchFilterSortPaginationAndSoftDelete_WorkCorrectly()
    {
        var fenOwner = await fixture.SeedUserAsync("Fen Owner", faculty: "Fen Fakültesi");
        var hukukOwner = await fixture.SeedUserAsync("Hukuk Owner", faculty: "Hukuk Fakültesi");
        using var fenClient = fixture.CreateClient(fenOwner.Id);
        using var hukukClient = fixture.CreateClient(hukukOwner.Id);
        using var publicClient = fixture.CreateClient();

        var tag = $"SRCH{Guid.NewGuid():N}"[..12];

        var l1Resp = await fenClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            $"{tag} Calculus Book", "Math textbook", ListingCategory.BooksAndResources, ListingType.Sale,
            ListingCondition.Used, 120m, "TRY", false, null, null, null, "Beyazıt"));
        var l1 = (await l1Resp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var l2Resp = await fenClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            $"{tag} Physics Calculator", "Scientific calculator", ListingCategory.Electronics, ListingType.Sale,
            ListingCondition.New, 350m, "TRY", false, null, null, null, "Avcılar"));
        var l2 = (await l2Resp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var l3Resp = await hukukClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            $"{tag} Laptop Need", "Finals week laptop need", ListingCategory.Electronics, ListingType.BorrowNeed,
            null, null, "TRY", true, null, "3 gün", 3, "Beyazıt"));
        var l3 = (await l3Resp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // GET by ID must NOT increment ViewCount
        var read1 = await publicClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{l2.Id}", PostgresTestFixture.JsonOptions);
        var read2 = await publicClient.GetFromJsonAsync<ListingDetailDto>($"/api/listings/{l2.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(0, read1!.ViewCount);
        Assert.Equal(0, read2!.ViewCount);

        // Explicit view increment works
        var viewResp = await publicClient.PostAsync($"/api/listings/{l2.Id}/views", null);
        Assert.Equal(HttpStatusCode.OK, viewResp.StatusCode);
        var viewDto = await viewResp.Content.ReadFromJsonAsync<ListingViewCountResponse>(PostgresTestFixture.JsonOptions);
        Assert.Equal(1, viewDto!.ViewCount);

        // Filter by search + type + price range + sort price_desc
        var filtered = await publicClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            $"/api/listings?search={tag}&type=Sale&minPrice=100&maxPrice=400&sortBy=price_desc&page=1&pageSize=1",
            PostgresTestFixture.JsonOptions);
        Assert.NotNull(filtered);
        Assert.Equal(2, filtered.TotalCount);
        Assert.Equal(2, filtered.TotalPages);
        Assert.True(filtered.HasNextPage);
        Assert.Single(filtered.Items);
        Assert.Equal(l2.Id, filtered.Items[0].Id);

        // Filter by faculty
        var hukukFiltered = await publicClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            $"/api/listings?search={tag}&faculty=Hukuk",
            PostgresTestFixture.JsonOptions);
        Assert.Single(hukukFiltered!.Items);
        Assert.Equal(l3.Id, hukukFiltered.Items[0].Id);

        // Non-owner cannot delete -> 403
        var forbiddenDel = await hukukClient.DeleteAsync($"/api/listings/{l1.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenDel.StatusCode);

        // Owner soft-deletes -> hidden from GET and feed
        var delResp = await fenClient.DeleteAsync($"/api/listings/{l1.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delResp.StatusCode);

        var getDeleted = await publicClient.GetAsync($"/api/listings/{l1.Id}");
        Assert.Equal(HttpStatusCode.NotFound, getDeleted.StatusCode);

        var afterDeleteFeed = await publicClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            $"/api/listings?search={tag}&type=Sale",
            PostgresTestFixture.JsonOptions);
        Assert.Single(afterDeleteFeed!.Items);
        Assert.Equal(l2.Id, afterDeleteFeed.Items[0].Id);
    }

    [Fact]
    public async Task ListingImages_PrimarySwapReorderAndDeletePromotion_WorkAtomically()
    {
        var owner = await fixture.SeedUserAsync("Image Owner");
        using var client = fixture.CreateClient(owner.Id);

        var createResp = await client.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Camera Kit", "DSLR camera", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 150m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Beyazıt"));
        var listing = (await createResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var img1Resp = await client.PostAsJsonAsync($"/api/listings/{listing.Id}/images", new AddListingImageRequest(
            "https://cdn.example.com/cam-1.jpg", null, "image/jpeg", 102400, 0, false));
        Assert.Equal(HttpStatusCode.Created, img1Resp.StatusCode);
        var img1 = (await img1Resp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.True(img1.IsPrimary); // First image becomes primary automatically

        var img2Resp = await client.PostAsJsonAsync($"/api/listings/{listing.Id}/images", new AddListingImageRequest(
            "https://cdn.example.com/cam-2.jpg", null, "image/webp", 98000, 1, true));
        Assert.Equal(HttpStatusCode.Created, img2Resp.StatusCode);
        var img2 = (await img2Resp.Content.ReadFromJsonAsync<ListingImageDto>(PostgresTestFixture.JsonOptions))!;
        Assert.True(img2.IsPrimary);

        var list = await client.GetFromJsonAsync<List<ListingImageDto>>($"/api/listings/{listing.Id}/images", PostgresTestFixture.JsonOptions);
        Assert.Equal(2, list!.Count);
        Assert.Single(list, i => i.IsPrimary);
        Assert.Equal(img2.Id, list.Single(i => i.IsPrimary).Id);

        // Removing primary promotes remaining image
        var removeResp = await client.DeleteAsync($"/api/listings/{listing.Id}/images/{img2.Id}");
        Assert.Equal(HttpStatusCode.NoContent, removeResp.StatusCode);

        var remaining = await client.GetFromJsonAsync<List<ListingImageDto>>($"/api/listings/{listing.Id}/images", PostgresTestFixture.JsonOptions);
        Assert.Single(remaining!);
        Assert.True(remaining![0].IsPrimary);
        Assert.Equal(img1.Id, remaining[0].Id);
    }

    [Fact]
    public async Task ListingImages_NeverExposeInternalStorageKeyInPublicResponses()
    {
        var owner = await fixture.SeedUserAsync("Image Privacy Owner");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var publicClient = fixture.CreateClient();

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Headphones", "Noise cancelling", ListingCategory.Electronics, ListingType.Sale,
            ListingCondition.New, 900m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        byte[] minimalPng =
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

        using var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(minimalPng);
        content.Headers.ContentType = new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
        form.Add(content, "file", "headphones.png");

        var uploadResp = await ownerClient.PostAsync($"/api/listings/{listing.Id}/images/upload", form);
        Assert.Equal(HttpStatusCode.Created, uploadResp.StatusCode);

        // Verify server-generated StorageKey IS persisted internally in PostgreSQL under listings/{listingId}/
        var persistedKey = await fixture.ExecuteDbAsync(db =>
            db.ListingImages
                .Where(li => li.ListingId == listing.Id)
                .Select(li => li.StorageKey)
                .SingleAsync());
        Assert.False(string.IsNullOrWhiteSpace(persistedKey));
        Assert.StartsWith($"listings/{listing.Id:N}/", persistedKey!, StringComparison.Ordinal);

        var uploadRaw = await uploadResp.Content.ReadAsStringAsync();
        Assert.DoesNotContain("storageKey", uploadRaw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(persistedKey!, uploadRaw, StringComparison.OrdinalIgnoreCase);

        var imagesRaw = await publicClient.GetStringAsync($"/api/listings/{listing.Id}/images");
        Assert.DoesNotContain("storageKey", imagesRaw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(persistedKey!, imagesRaw, StringComparison.OrdinalIgnoreCase);

        var detailRaw = await publicClient.GetStringAsync($"/api/listings/{listing.Id}");
        Assert.DoesNotContain("storageKey", detailRaw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(persistedKey!, detailRaw, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ArchivedAndCancelledListings_AreRestrictedToOwnerOnly()
    {
        var owner = await fixture.SeedUserAsync("Archive Owner");
        var other = await fixture.SeedUserAsync("Archive Outsider");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var otherClient = fixture.CreateClient(other.Id);
        using var anonClient = fixture.CreateClient();

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Private Archived Desk", "Study desk", ListingCategory.HomeAndDorm, ListingType.Sale,
            ListingCondition.Used, 600m, "TRY", false, null, null, null, "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{listing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Archived))).StatusCode);

        // Anonymous cannot query archived feed or fetch listing/images directly
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/listings?status=Archived")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/listings/{listing.Id}/images")).StatusCode);

        // Non-owner cannot query owner's archived listings or view detail
        Assert.Equal(HttpStatusCode.Forbidden, (await otherClient.GetAsync($"/api/listings?status=Archived&ownerId={owner.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await otherClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
        var otherOwnArchived = await otherClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            "/api/listings?status=Archived",
            PostgresTestFixture.JsonOptions);
        Assert.DoesNotContain(otherOwnArchived!.Items, l => l.Id == listing.Id);

        // Owner CAN query their own archived listings and view detail
        var ownerArchived = await ownerClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            "/api/listings?status=Archived",
            PostgresTestFixture.JsonOptions);
        Assert.Contains(ownerArchived!.Items, l => l.Id == listing.Id);
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
    }

    [Fact]
    public async Task ListingsQuery_RejectsInvalidEnumFilterValues()
    {
        using var publicClient = fixture.CreateClient();

        Assert.Equal(HttpStatusCode.BadRequest, (await publicClient.GetAsync("/api/listings?type=999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await publicClient.GetAsync("/api/listings?category=999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await publicClient.GetAsync("/api/listings?condition=999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await publicClient.GetAsync("/api/listings?status=999")).StatusCode);
    }

    [Fact]
    public async Task SoftDeleteListing_AutomaticallyRejectsPendingBorrowRequestsAndNotifiesRequesters()
    {
        var owner = await fixture.SeedUserAsync("Delete Cleanup Owner");
        var borrowerA = await fixture.SeedUserAsync("Delete Cleanup Borrower A");
        var borrowerB = await fixture.SeedUserAsync("Delete Cleanup Borrower B");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var clientA = fixture.CreateClient(borrowerA.Id);
        using var clientB = fixture.CreateClient(borrowerB.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Lab Coat", "Medium lab coat", ListingCategory.ClothingAndAccessories, ListingType.Rent,
            ListingCondition.Used, 40m, "TRY", false, RentalPeriod.Weekly, "1 hafta", 7, "Cerrahpaşa")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        var reqA = (await (await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Need for lab"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;
        var reqB = (await (await clientB.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing.Id, null, null, 7, "1 hafta", "Need too"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.NoContent, (await ownerClient.DeleteAsync($"/api/listings/{listing.Id}")).StatusCode);

        var reqAAfter = await clientA.GetFromJsonAsync<BorrowRequestDto>($"/api/borrow-requests/{reqA.Id}", PostgresTestFixture.JsonOptions);
        var reqBAfter = await clientB.GetFromJsonAsync<BorrowRequestDto>($"/api/borrow-requests/{reqB.Id}", PostgresTestFixture.JsonOptions);

        Assert.Equal(BorrowRequestStatus.Rejected, reqAAfter!.Status);
        Assert.False(string.IsNullOrWhiteSpace(reqAAfter.ResponseNote));
        Assert.Equal(BorrowRequestStatus.Rejected, reqBAfter!.Status);

        var notifsA = await clientA.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(notifsA!.Items, n => n.Type == NotificationType.BorrowRequestRejected && n.ReferenceId == reqA.Id);
    }

    [Fact]
    public async Task IncrementViewCount_IgnoresOwnerAndDeduplicatesRepeatedViewsFromSameViewer()
    {
        var owner = await fixture.SeedUserAsync("View Owner");
        var viewerA = await fixture.SeedUserAsync("View Student A");
        var viewerB = await fixture.SeedUserAsync("View Student B");

        using var ownerClient = fixture.CreateClient(owner.Id);
        using var viewerAClient = fixture.CreateClient(viewerA.Id);
        using var viewerBClient = fixture.CreateClient(viewerB.Id);

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Guitar", "Acoustic guitar", ListingCategory.Other, ListingType.Sale,
            ListingCondition.Used, 1200m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Owner viewing own listing must NOT increment ViewCount
        var ownerView = await (await ownerClient.PostAsync($"/api/listings/{listing.Id}/views", null))
            .Content.ReadFromJsonAsync<ListingViewCountResponse>(PostgresTestFixture.JsonOptions);
        Assert.Equal(0, ownerView!.ViewCount);

        // Viewer A first view increments to 1; repeated immediate view stays 1
        var vA1 = await (await viewerAClient.PostAsync($"/api/listings/{listing.Id}/views", null))
            .Content.ReadFromJsonAsync<ListingViewCountResponse>(PostgresTestFixture.JsonOptions);
        var vA2 = await (await viewerAClient.PostAsync($"/api/listings/{listing.Id}/views", null))
            .Content.ReadFromJsonAsync<ListingViewCountResponse>(PostgresTestFixture.JsonOptions);
        Assert.Equal(1, vA1!.ViewCount);
        Assert.Equal(1, vA2!.ViewCount);

        // Distinct Viewer B increments to 2
        var vB1 = await (await viewerBClient.PostAsync($"/api/listings/{listing.Id}/views", null))
            .Content.ReadFromJsonAsync<ListingViewCountResponse>(PostgresTestFixture.JsonOptions);
        Assert.Equal(2, vB1!.ViewCount);
    }

    [Fact]
    public async Task CancelledListings_AreRestrictedToOwnerOnlyAndRejectViews()
    {
        var owner = await fixture.SeedUserAsync("CancelVis Owner");
        var outsider = await fixture.SeedUserAsync("CancelVis Outsider");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var outsiderClient = fixture.CreateClient(outsider.Id);
        using var anonClient = fixture.CreateClient();

        var listing = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Cancelled Lamp", "Desk lamp", ListingCategory.HomeAndDorm, ListingType.Sale,
            ListingCondition.Used, 150m, "TRY", false, null, null, null, "Beyazıt")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{listing.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Cancelled))).StatusCode);

        // Anonymous blocked on cancelled feed, detail, images, and views
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonClient.GetAsync("/api/listings?status=Cancelled")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.GetAsync($"/api/listings/{listing.Id}/images")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anonClient.PostAsync($"/api/listings/{listing.Id}/views", null)).StatusCode);

        // Non-owner blocked on owner's cancelled feed, detail, images, and views
        Assert.Equal(HttpStatusCode.Forbidden, (await outsiderClient.GetAsync($"/api/listings?status=Cancelled&ownerId={owner.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsiderClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsiderClient.GetAsync($"/api/listings/{listing.Id}/images")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await outsiderClient.PostAsync($"/api/listings/{listing.Id}/views", null)).StatusCode);

        // Owner CAN see their own cancelled listing in feed and detail
        var ownerCancelled = await ownerClient.GetFromJsonAsync<PagedResponse<ListingSummaryDto>>(
            "/api/listings?status=Cancelled",
            PostgresTestFixture.JsonOptions);
        Assert.Contains(ownerCancelled!.Items, l => l.Id == listing.Id);
        Assert.Equal(HttpStatusCode.OK, (await ownerClient.GetAsync($"/api/listings/{listing.Id}")).StatusCode);
    }

    [Fact]
    public async Task ArchivingOrCancellingListing_AutomaticallyRejectsPendingRequestsAndNotifiesRequesters()
    {
        var owner = await fixture.SeedUserAsync("StatusCleanup Owner");
        var borrowerA = await fixture.SeedUserAsync("StatusCleanup Borrower A");
        var borrowerB = await fixture.SeedUserAsync("StatusCleanup Borrower B");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var clientA = fixture.CreateClient(borrowerA.Id);
        using var clientB = fixture.CreateClient(borrowerB.Id);

        // Listing 1 -> Archived with pending request
        var listing1 = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Thermal Camera", "Lab camera", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 200m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
        var req1 = (await (await clientA.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing1.Id, null, null, 1, "1 gün", "Need camera"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{listing1.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Archived))).StatusCode);

        var req1After = await clientA.GetFromJsonAsync<BorrowRequestDto>($"/api/borrow-requests/{req1.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(BorrowRequestStatus.Rejected, req1After!.Status);
        Assert.False(string.IsNullOrWhiteSpace(req1After.ResponseNote));
        var notifsA = await clientA.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(notifsA!.Items, n => n.Type == NotificationType.BorrowRequestRejected && n.ReferenceId == req1.Id);

        // Listing 2 -> Cancelled with pending request
        var listing2 = (await (await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Soldering Kit", "Electronics kit", ListingCategory.Electronics, ListingType.Rent,
            ListingCondition.Used, 50m, "TRY", false, RentalPeriod.Daily, "1 gün", 1, "Avcılar")))
            .Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;
        var req2 = (await (await clientB.PostAsJsonAsync("/api/borrow-requests", new CreateBorrowRequestRequest(
            listing2.Id, null, null, 1, "1 gün", "Need kit"))).Content.ReadFromJsonAsync<BorrowRequestDto>(PostgresTestFixture.JsonOptions))!;

        Assert.Equal(HttpStatusCode.OK, (await ownerClient.PatchAsJsonAsync(
            $"/api/listings/{listing2.Id}/status",
            new UpdateListingStatusRequest(ListingStatus.Cancelled))).StatusCode);

        var req2After = await clientB.GetFromJsonAsync<BorrowRequestDto>($"/api/borrow-requests/{req2.Id}", PostgresTestFixture.JsonOptions);
        Assert.Equal(BorrowRequestStatus.Rejected, req2After!.Status);
        Assert.False(string.IsNullOrWhiteSpace(req2After.ResponseNote));
        var notifsB = await clientB.GetFromJsonAsync<PagedResponse<NotificationDto>>("/api/notifications", PostgresTestFixture.JsonOptions);
        Assert.Contains(notifsB!.Items, n => n.Type == NotificationType.BorrowRequestRejected && n.ReferenceId == req2.Id);
    }
}
