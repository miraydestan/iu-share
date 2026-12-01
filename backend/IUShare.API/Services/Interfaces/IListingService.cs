using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;

namespace IUShare.API.Services.Interfaces;

public interface IListingService
{
    Task<PagedResponse<ListingSummaryDto>> GetListingsAsync(
        ListingFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<ListingDetailDto> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken = default);

    Task<ListingViewCountResponse> IncrementViewCountAsync(
        Guid id,
        CancellationToken cancellationToken = default);

    Task<ListingDetailDto> CreateAsync(
        CreateListingRequest request,
        CancellationToken cancellationToken = default);

    Task<ListingDetailDto> UpdateAsync(
        Guid id,
        UpdateListingRequest request,
        CancellationToken cancellationToken = default);

    Task<ListingDetailDto> UpdateStatusAsync(
        Guid id,
        UpdateListingStatusRequest request,
        CancellationToken cancellationToken = default);

    Task SoftDeleteAsync(
        Guid id,
        CancellationToken cancellationToken = default);
}
