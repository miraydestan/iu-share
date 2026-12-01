using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/users")]
public sealed class UsersController(IUserService userService) : ControllerBase
{
    /// <summary>
    /// Gets the current user's non-auth profile (Development-only X-Dev-User-Id header until Phase 3 JWT).
    /// </summary>
    [HttpGet("me")]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserProfileDto>> GetCurrentProfile(CancellationToken cancellationToken)
    {
        var profile = await userService.GetCurrentProfileAsync(cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Updates editable non-auth profile fields for the current user (Development-only until Phase 3 JWT).
    /// </summary>
    [HttpPut("me")]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserProfileDto>> UpdateCurrentProfile(
        [FromBody] UpdateUserProfileRequest request,
        CancellationToken cancellationToken)
    {
        var profile = await userService.UpdateCurrentProfileAsync(request, cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Gets a student's public profile without exposing email or internal account fields.
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(PublicUserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PublicUserProfileDto>> GetPublicProfile(
        Guid id,
        CancellationToken cancellationToken)
    {
        var profile = await userService.GetPublicProfileAsync(id, cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Gets paginated active listings published by the specified user.
    /// </summary>
    [HttpGet("{id:guid}/listings")]
    [ProducesResponseType(typeof(PagedResponse<ListingSummaryDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PagedResponse<ListingSummaryDto>>> GetUserListings(
        Guid id,
        [FromQuery] PaginationQuery pagination,
        CancellationToken cancellationToken)
    {
        var listings = await userService.GetUserListingsAsync(id, pagination, cancellationToken);
        return Ok(listings);
    }
}
