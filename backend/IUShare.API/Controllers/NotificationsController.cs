using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(
    INotificationService notificationService,
    IPushTokenService pushTokenService,
    INotificationPreferenceService preferenceService) : ControllerBase
{
    /// <summary>
    /// Lists paginated notifications for the current authenticated user.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<NotificationDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<NotificationDto>>> GetNotifications(
        [FromQuery] NotificationFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await notificationService.GetNotificationsAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Gets the unread notification count for the current development user.
    /// </summary>
    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(NotificationUnreadCountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<NotificationUnreadCountDto>> GetUnreadCount(
        CancellationToken cancellationToken)
    {
        var result = await notificationService.GetUnreadCountAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Marks a single notification owned by the current development user as read.
    /// </summary>
    [HttpPatch("{id:guid}/read")]
    [ProducesResponseType(typeof(NotificationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<NotificationDto>> MarkAsRead(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await notificationService.MarkAsReadAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Marks all unread notifications for the current development user as read.
    /// </summary>
    [HttpPost("read-all")]
    [ProducesResponseType(typeof(MarkAllNotificationsReadDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<MarkAllNotificationsReadDto>> MarkAllAsRead(
        CancellationToken cancellationToken)
    {
        var result = await notificationService.MarkAllAsReadAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Deletes a notification owned by the current development user.
    /// </summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(
        Guid id,
        CancellationToken cancellationToken)
    {
        await notificationService.DeleteAsync(id, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Deletes all notifications owned by the current authenticated user.
    /// </summary>
    [HttpDelete]
    [ProducesResponseType(typeof(DeleteAllNotificationsDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<DeleteAllNotificationsDto>> DeleteAll(
        CancellationToken cancellationToken)
    {
        var result = await notificationService.DeleteAllAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Registers or refreshes the caller's Expo push token (idempotent upsert; owner is always the JWT user).
    /// </summary>
    [HttpPut("push-tokens")]
    [ProducesResponseType(typeof(PushTokenDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PushTokenDto>> RegisterPushToken(
        [FromBody] RegisterPushTokenRequest request,
        CancellationToken cancellationToken)
    {
        var result = await pushTokenService.RegisterAsync(request, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Lists the caller's active push tokens (one per registered device).
    /// </summary>
    [HttpGet("push-tokens")]
    [ProducesResponseType(typeof(IReadOnlyList<PushTokenDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<IReadOnlyList<PushTokenDto>>> GetPushTokens(
        CancellationToken cancellationToken)
    {
        var result = await pushTokenService.GetMyTokensAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Deletes one of the caller's own push tokens by id; another user's token id returns 404.
    /// </summary>
    [HttpDelete("push-tokens/{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeletePushToken(
        Guid id,
        CancellationToken cancellationToken)
    {
        await pushTokenService.UnregisterByIdAsync(id, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Unregisters the caller's own push token by value (used on logout). Idempotent; never reveals whether a
    /// token belongs to someone else.
    /// </summary>
    [HttpPost("push-tokens/unregister")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> UnregisterPushToken(
        [FromBody] UnregisterPushTokenRequest request,
        CancellationToken cancellationToken)
    {
        await pushTokenService.UnregisterByTokenAsync(request.ExpoPushToken, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Gets the caller's notification preferences (all enabled when never customized).
    /// </summary>
    [HttpGet("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<NotificationPreferencesDto>> GetPreferences(
        CancellationToken cancellationToken)
    {
        var result = await preferenceService.GetAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Updates the caller's notification preferences.
    /// </summary>
    [HttpPut("preferences")]
    [ProducesResponseType(typeof(NotificationPreferencesDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<NotificationPreferencesDto>> UpdatePreferences(
        [FromBody] UpdateNotificationPreferencesRequest request,
        CancellationToken cancellationToken)
    {
        var result = await preferenceService.UpdateAsync(request, cancellationToken);
        return Ok(result);
    }
}
