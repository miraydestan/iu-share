using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Favorites;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/favorites")]
public sealed class FavoritesController(IFavoriteService favoriteService) : ControllerBase
{
    /// <summary>
    /// Lists the current development user's favorited non-deleted listings.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<FavoriteItemDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<FavoriteItemDto>>> GetFavorites(
        [FromQuery] PaginationQuery pagination,
        CancellationToken cancellationToken)
    {
        var favorites = await favoriteService.GetCurrentUserFavoritesAsync(pagination, cancellationToken);
        return Ok(favorites);
    }

    /// <summary>
    /// Checks whether a listing is currently favorited by the current development user.
    /// </summary>
    [HttpGet("{listingId:guid}/status")]
    [ProducesResponseType(typeof(FavoriteStatusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<FavoriteStatusDto>> GetFavoriteStatus(
        Guid listingId,
        CancellationToken cancellationToken)
    {
        var status = await favoriteService.GetFavoriteStatusAsync(listingId, cancellationToken);
        return Ok(status);
    }

    /// <summary>
    /// Adds a listing to the current development user's favorites.
    /// </summary>
    [HttpPost("{listingId:guid}")]
    [ProducesResponseType(typeof(FavoriteItemDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<FavoriteItemDto>> AddFavorite(
        Guid listingId,
        CancellationToken cancellationToken)
    {
        var favorite = await favoriteService.AddFavoriteAsync(listingId, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, favorite);
    }

    /// <summary>
    /// Removes a listing from the current development user's favorites.
    /// </summary>
    [HttpDelete("{listingId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveFavorite(
        Guid listingId,
        CancellationToken cancellationToken)
    {
        await favoriteService.RemoveFavoriteAsync(listingId, cancellationToken);
        return NoContent();
    }
}
