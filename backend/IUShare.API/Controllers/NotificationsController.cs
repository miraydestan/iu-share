using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Notifications;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/notifications")]
public sealed class NotificationsController(INotificationService notificationService) : ControllerBase
{
    /// <summary>
    /// Lists paginated notifications for the current development user.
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
}
