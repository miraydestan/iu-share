using System.Net;
using System.Net.Http.Json;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Favorites;
using IUShare.API.DTOs.Listings;
using IUShare.API.Models.Enums;
using IUShare.Tests.Infrastructure;

namespace IUShare.Tests;

[Collection(PostgresTestCollection.Name)]
public sealed class FavoriteTests(PostgresTestFixture fixture)
{
    [Fact]
    public async Task Favorites_PreventsDuplicatesAndValidatesListingAvailability()
    {
        var owner = await fixture.SeedUserAsync("Fav Listing Owner");
        var student = await fixture.SeedUserAsync("Fav Student");
        using var ownerClient = fixture.CreateClient(owner.Id);
        using var studentClient = fixture.CreateClient(student.Id);

        var listingResp = await ownerClient.PostAsJsonAsync("/api/listings", new CreateListingRequest(
            "Winter Coat", "Warm coat", ListingCategory.ClothingAndAccessories, ListingType.Sale,
            ListingCondition.Used, 400m, "TRY", false, null, null, null, "Beyazıt"));
        var listing = (await listingResp.Content.ReadFromJsonAsync<ListingDetailDto>(PostgresTestFixture.JsonOptions))!;

        // Add favorite -> 201
        var addResp = await studentClient.PostAsync($"/api/favorites/{listing.Id}", null);
        Assert.Equal(HttpStatusCode.Created, addResp.StatusCode);

        // Duplicate favorite -> 409
        var dupResp = await studentClient.PostAsync($"/api/favorites/{listing.Id}", null);
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);

        // List favorites returns the item
        var list = await studentClient.GetFromJsonAsync<PagedResponse<FavoriteItemDto>>(
            "/api/favorites",
            PostgresTestFixture.JsonOptions);
        Assert.Contains(list!.Items, f => f.ListingId == listing.Id);

        // Remove favorite -> 204
        var delResp = await studentClient.DeleteAsync($"/api/favorites/{listing.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delResp.StatusCode);

        // Soft-delete listing then attempt to favorite -> 404
        await ownerClient.DeleteAsync($"/api/listings/{listing.Id}");
        var deletedFavResp = await studentClient.PostAsync($"/api/favorites/{listing.Id}", null);
        Assert.Equal(HttpStatusCode.NotFound, deletedFavResp.StatusCode);
    }
}
