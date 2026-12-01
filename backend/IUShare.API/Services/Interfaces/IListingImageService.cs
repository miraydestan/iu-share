using IUShare.API.DTOs.Listings;

namespace IUShare.API.Services.Interfaces;

/// <summary>
/// Manages listing image metadata records.
/// Cloud/object storage binary upload integration will plug in ahead of AddImageAsync in a later phase.
/// </summary>
public interface IListingImageService
{
    Task<IReadOnlyList<ListingImageDto>> GetImagesAsync(
        Guid listingId,
        CancellationToken cancellationToken = default);

    Task<ListingImageDto> AddImageAsync(
        Guid listingId,
        AddListingImageRequest request,
        CancellationToken cancellationToken = default);

    Task<ListingImageDto> UpdateDisplayOrderAsync(
        Guid listingId,
        Guid imageId,
        UpdateListingImageOrderRequest request,
        CancellationToken cancellationToken = default);

    Task<ListingImageDto> SetPrimaryImageAsync(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken = default);

    Task RemoveImageAsync(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken = default);
}
