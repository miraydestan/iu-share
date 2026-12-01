using IUShare.API.DTOs.Listings;

namespace IUShare.API.DTOs.Favorites;

public sealed record FavoriteItemDto(
    Guid Id,
    Guid ListingId,
    DateTime CreatedAtUtc,
    ListingSummaryDto Listing);

public sealed record FavoriteStatusDto(
    Guid ListingId,
    bool IsFavorite);
