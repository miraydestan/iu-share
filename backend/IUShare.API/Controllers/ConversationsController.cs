using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Extensions;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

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
    /// Lists paginated conversations for the authenticated user ordered by most recent activity.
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
    /// Gets the total unread message count across all conversations for the authenticated user.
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
    /// Removes (hides) a conversation from the authenticated participant's conversation list without affecting the other participant.
    /// </summary>
    [HttpDelete("{id:guid}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> DeleteConversation(
        Guid id,
        CancellationToken cancellationToken)
    {
        await messagingService.DeleteConversationAsync(id, cancellationToken);
        return NoContent();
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
        [FromQuery] MessageHistoryQuery query,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.GetMessagesAsync(id, query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Sends a text message or reply in a conversation and broadcasts it in real time via SignalR.
    /// </summary>
    [HttpPost("{id:guid}/messages")]
    [EnableRateLimiting(ServiceCollectionExtensions.MessagingSendRateLimitPolicy)]
    [ProducesResponseType(typeof(MessageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<MessageDto>> SendMessage(
        Guid id,
        [FromBody] SendMessageRequest request,
        CancellationToken cancellationToken)
    {
        var created = await messagingService.SendMessageAsync(id, request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>
    /// Sends a message with 1 to 4 validated image attachments (multipart/form-data) and broadcasts it via SignalR.
    /// </summary>
    [HttpPost("{id:guid}/messages/media")]
    [EnableRateLimiting(ServiceCollectionExtensions.MediaUploadRateLimitPolicy)]
    [RequestSizeLimit(22 * 1024 * 1024)]
    [Consumes("multipart/form-data")]
    [ProducesResponseType(typeof(MessageDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status429TooManyRequests)]
    public async Task<ActionResult<MessageDto>> SendMediaMessage(
        Guid id,
        [FromForm] List<IFormFile> files,
        [FromForm] string? content,
        [FromForm] Guid? replyToMessageId,
        [FromForm] Guid? clientMessageId,
        CancellationToken cancellationToken)
    {
        var created = await messagingService.SendMediaMessageAsync(
            id,
            content,
            replyToMessageId,
            clientMessageId,
            files,
            cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>
    /// Soft-deletes a message sent by the authenticated user and removes its stored attachment files.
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
    /// Marks all incoming unread messages in a conversation as read and broadcasts the read receipt via SignalR.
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

    /// <summary>
    /// Acknowledges delivery of a specific incoming message and notifies the sender via SignalR.
    /// </summary>
    [HttpPost("{id:guid}/messages/{messageId:guid}/delivered")]
    [ProducesResponseType(typeof(MarkDeliveredResultDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<MarkDeliveredResultDto>> MarkDelivered(
        Guid id,
        Guid messageId,
        CancellationToken cancellationToken)
    {
        var result = await messagingService.MarkMessageDeliveredAsync(id, messageId, cancellationToken);
        return Ok(result);
    }
}
