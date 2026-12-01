using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Favorites;

namespace IUShare.API.Services.Interfaces;

public interface IFavoriteService
{
    Task<PagedResponse<FavoriteItemDto>> GetCurrentUserFavoritesAsync(
        PaginationQuery pagination,
        CancellationToken cancellationToken = default);

    Task<FavoriteItemDto> AddFavoriteAsync(
        Guid listingId,
        CancellationToken cancellationToken = default);

    Task RemoveFavoriteAsync(
        Guid listingId,
        CancellationToken cancellationToken = default);

    Task<FavoriteStatusDto> GetFavoriteStatusAsync(
        Guid listingId,
        CancellationToken cancellationToken = default);
}
