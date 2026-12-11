using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;
using IUShare.API.Extensions;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/users")]
public sealed class UsersController(IUserService userService) : ControllerBase
{
    /// <summary>
    /// Gets the current authenticated user's profile.
    /// </summary>
    [HttpGet("me")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserProfileDto>> GetCurrentProfile(CancellationToken cancellationToken)
    {
        var profile = await userService.GetCurrentProfileAsync(cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Updates editable non-auth profile fields for the current authenticated user.
    /// </summary>
    [HttpPut("me")]
    [Authorize]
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
    /// Uploads a validated profile avatar image (JPG, PNG, WebP) for the current authenticated user
    /// and removes the user's previous locally stored avatar file upon success.
    /// </summary>
    [HttpPost("me/avatar")]
    [Authorize]
    [EnableRateLimiting(ServiceCollectionExtensions.MediaUploadRateLimitPolicy)]
    [RequestSizeLimit(10 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<UserProfileDto>> UploadAvatar(
        IFormFile file,
        CancellationToken cancellationToken)
    {
        var profile = await userService.UploadCurrentUserAvatarAsync(file, cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Removes the current authenticated user's profile avatar, clearing AvatarUrl in the database
    /// and deleting the user's own locally stored avatar file if it is no longer referenced.
    /// </summary>
    [HttpDelete("me/avatar")]
    [Authorize]
    [ProducesResponseType(typeof(UserProfileDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<UserProfileDto>> DeleteAvatar(CancellationToken cancellationToken)
    {
        var profile = await userService.DeleteCurrentUserAvatarAsync(cancellationToken);
        return Ok(profile);
    }

    /// <summary>
    /// Permanently deletes and anonymizes the current authenticated user's account,
    /// revokes all active tokens, removes personal/device records, archives owned listings,
    /// and cleans up user-owned media files while preserving other users' conversation history.
    /// </summary>
    [HttpDelete("me")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<IActionResult> DeleteCurrentAccount(CancellationToken cancellationToken)
    {
        await userService.DeleteCurrentAccountAsync(cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Gets a student's public profile without exposing email or internal account fields.
    /// </summary>
    [HttpGet("{id:guid}")]
    [AllowAnonymous]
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
    [AllowAnonymous]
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

    /// <summary>
    /// Lists users blocked by the current authenticated user.
    /// </summary>
    [HttpGet("me/blocks")]
    [Authorize]
    [ProducesResponseType(typeof(IReadOnlyList<BlockedUserDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<IReadOnlyList<BlockedUserDto>>> GetBlockedUsers(
        CancellationToken cancellationToken)
    {
        var blocked = await userService.GetBlockedUsersAsync(cancellationToken);
        return Ok(blocked);
    }

    /// <summary>
    /// Blocks the specified user for the current authenticated user.
    /// </summary>
    [HttpPost("{id:guid}/block")]
    [Authorize]
    [ProducesResponseType(typeof(BlockedUserDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<BlockedUserDto>> BlockUser(
        Guid id,
        CancellationToken cancellationToken)
    {
        var blocked = await userService.BlockUserAsync(id, cancellationToken);
        return Ok(blocked);
    }

    /// <summary>
    /// Removes a user block created by the current authenticated user.
    /// </summary>
    [HttpDelete("{id:guid}/block")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UnblockUser(
        Guid id,
        CancellationToken cancellationToken)
    {
        await userService.UnblockUserAsync(id, cancellationToken);
        return NoContent();
    }
}
