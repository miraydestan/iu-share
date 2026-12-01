using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.Extensions;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/listings")]
public sealed class ListingsController(IListingService listingService) : ControllerBase
{
    /// <summary>
    /// Searches, filters, sorts, and paginates non-deleted listings (defaults to Active status;
    /// Archived and Cancelled statuses are restricted to the listing owner).
    /// </summary>
    [HttpGet]
    [AllowAnonymous]
    [ProducesResponseType(typeof(PagedResponse<ListingSummaryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PagedResponse<ListingSummaryDto>>> GetListings(
        [FromQuery] ListingFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await listingService.GetListingsAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Retrieves a single non-deleted listing by ID without mutating its view count.
    /// </summary>
    [HttpGet("{id:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(typeof(ListingDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ListingDetailDto>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var listing = await listingService.GetByIdAsync(id, cancellationToken);
        return Ok(listing);
    }

    /// <summary>
    /// Explicitly increments the listing's view count (owner views are ignored and repeated views per viewer are deduplicated).
    /// </summary>
    [HttpPost("{id:guid}/views")]
    [AllowAnonymous]
    [EnableRateLimiting(ServiceCollectionExtensions.ListingViewsRateLimitPolicy)]
    [ProducesResponseType(typeof(ListingViewCountResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<ListingViewCountResponse>> IncrementViewCount(
        Guid id,
        CancellationToken cancellationToken)
    {
        var response = await listingService.IncrementViewCountAsync(id, cancellationToken);
        return Ok(response);
    }

    /// <summary>
    /// Creates a new listing owned by the current authenticated user.
    /// </summary>
    [HttpPost]
    [Authorize]
    [ProducesResponseType(typeof(ListingDetailDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<ListingDetailDto>> Create(
        [FromBody] CreateListingRequest request,
        CancellationToken cancellationToken)
    {
        var created = await listingService.CreateAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    /// <summary>
    /// Updates an existing listing owned by the current authenticated user.
    /// </summary>
    [HttpPut("{id:guid}")]
    [Authorize]
    [ProducesResponseType(typeof(ListingDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ListingDetailDto>> Update(
        Guid id,
        [FromBody] UpdateListingRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await listingService.UpdateAsync(id, request, cancellationToken);
        return Ok(updated);
    }

    /// <summary>
    /// Transitions a listing's status when permitted by ownership and transaction state.
    /// </summary>
    [HttpPatch("{id:guid}/status")]
    [Authorize]
    [ProducesResponseType(typeof(ListingDetailDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ListingDetailDto>> UpdateStatus(
        Guid id,
        [FromBody] UpdateListingStatusRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await listingService.UpdateStatusAsync(id, request, cancellationToken);
        return Ok(updated);
    }

    /// <summary>
    /// Soft-deletes a listing owned by the current authenticated user.
    /// </summary>
    [HttpDelete("{id:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<IActionResult> SoftDelete(
        Guid id,
        CancellationToken cancellationToken)
    {
        await listingService.SoftDeleteAsync(id, cancellationToken);
        return NoContent();
    }
}
