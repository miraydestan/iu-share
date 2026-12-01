using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/conversations")]
public sealed class ConversationsController(IMessagingService messagingService) : ControllerBase
{
    /// <summary>
    /// Creates a 1-to-1 conversation for a listing or returns the existing conversation for this participant.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(ConversationDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ConversationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ConversationDto>> CreateOrGet(
        [FromBody] CreateConversationRequest request,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.CreateOrGetConversationAsync(request, cancellationToken);
        return result.Created
            ? CreatedAtAction(nameof(GetById), new { id = result.Conversation.Id }, result.Conversation)
            : Ok(result.Conversation);
    }

    /// <summary>
    /// Lists paginated conversations for the current development user ordered by most recent activity.
    /// </summary>
    [HttpGet]
    [ProducesResponseType(typeof(PagedResponse<ConversationDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<PagedResponse<ConversationDto>>> GetConversations(
        [FromQuery] PaginationQuery pagination,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.GetConversationsAsync(pagination, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Gets the total unread message count across all conversations for the current development user.
    /// </summary>
    [HttpGet("unread-count")]
    [ProducesResponseType(typeof(UnreadCountDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    public async Task<ActionResult<UnreadCountDto>> GetUnreadCount(CancellationToken cancellationToken)
    {
        var result = await messagingService.GetTotalUnreadCountAsync(cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Gets details for a specific conversation (participants only).
    /// </summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(ConversationDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ConversationDto>> GetById(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.GetConversationByIdAsync(id, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Gets paginated non-deleted messages for a conversation (participants only).
    /// </summary>
    [HttpGet("{id:guid}/messages")]
    [ProducesResponseType(typeof(PagedResponse<MessageDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<PagedResponse<MessageDto>>> GetMessages(
        Guid id,
        [FromQuery] PaginationQuery pagination,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.GetMessagesAsync(id, pagination, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Sends a message or reply in a conversation (participants only; REST-only in Phase 2).
    /// </summary>
    [HttpPost("{id:guid}/messages")]
    [ProducesResponseType(typeof(MessageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MessageDto>> SendMessage(
        Guid id,
        [FromBody] SendMessageRequest request,
        CancellationToken cancellationToken)
    {
        var created = await messagingService.SendMessageAsync(id, request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>
    /// Soft-deletes a message sent by the current development user.
    /// </summary>
    [HttpDelete("{id:guid}/messages/{messageId:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteMessage(
        Guid id,
        Guid messageId,
        CancellationToken cancellationToken)
    {
        await messagingService.DeleteMessageAsync(id, messageId, cancellationToken);
        return NoContent();
    }

    /// <summary>
    /// Marks all incoming unread messages in a conversation as read (participants only).
    /// </summary>
    [HttpPost("{id:guid}/read")]
    [ProducesResponseType(typeof(MarkReadResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MarkReadResultDto>> MarkAsRead(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.MarkConversationAsReadAsync(id, cancellationToken);
        return Ok(result);
    }
}
