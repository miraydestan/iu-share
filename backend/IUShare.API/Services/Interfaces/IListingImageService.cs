using IUShare.API.DTOs.Listings;
using Microsoft.AspNetCore.Http;

namespace IUShare.API.Services.Interfaces;

/// <summary>
/// Manages listing images (both binary uploads via IFileStorageService and metadata records).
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

    Task<ListingImageDto> UploadImageAsync(
        Guid listingId,
        IFormFile file,
        bool isPrimary = false,
        int? displayOrder = null,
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
