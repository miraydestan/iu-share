using IUShare.API.DTOs.Listings;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/listings/{listingId:guid}/images")]
public sealed class ListingImagesController(IListingImageService listingImageService) : ControllerBase
{
    /// <summary>
    /// Lists image metadata for a non-deleted listing ordered by primary flag and display order.
    /// </summary>
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(IReadOnlyList<ListingImageDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<ListingImageDto>>> GetImages(
        Guid listingId,
        CancellationToken cancellationToken)
    {
        var images = await listingImageService.GetImagesAsync(listingId, cancellationToken);
        return Ok(images);
    }

    /// <summary>
    /// Adds image metadata for a listing (metadata-only; cloud storage upload integration is planned later).
    /// </summary>
    [HttpPost]
    [Authorize]
    [ProducesResponseType(typeof(ListingImageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ListingImageDto>> AddImage(
        Guid listingId,
        [FromBody] AddListingImageRequest request,
        CancellationToken cancellationToken)
    {
        var created = await listingImageService.AddImageAsync(listingId, request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>
    /// Updates the display order of a listing image.
    /// </summary>
    [HttpPatch("{imageId:guid}/order")]
    [Authorize]
    [ProducesResponseType(typeof(ListingImageDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ListingImageDto>> UpdateDisplayOrder(
        Guid listingId,
        Guid imageId,
        [FromBody] UpdateListingImageOrderRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await listingImageService.UpdateDisplayOrderAsync(listingId, imageId, request, cancellationToken);
        return Ok(updated);
    }

    /// <summary>
    /// Marks a listing image as the primary cover image, demoting any previous primary image atomically.
    /// </summary>
    [HttpPatch("{imageId:guid}/primary")]
    [Authorize]
    [ProducesResponseType(typeof(ListingImageDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ListingImageDto>> SetPrimary(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken)
    {
        var updated = await listingImageService.SetPrimaryImageAsync(listingId, imageId, cancellationToken);
        return Ok(updated);
    }

    /// <summary>
    /// Removes image metadata from a listing and promotes the next image if the primary image was removed.
    /// </summary>
    [HttpDelete("{imageId:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> RemoveImage(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken)
    {
        await listingImageService.RemoveImageAsync(listingId, imageId, cancellationToken);
        return NoContent();
    }
}
