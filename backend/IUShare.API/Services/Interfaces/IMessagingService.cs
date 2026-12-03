using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;
using Microsoft.AspNetCore.Http;

namespace IUShare.API.Services.Interfaces;

public interface IMessagingService
{
    Task EnsureParticipantAccessAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task<CreateOrGetConversationResult> CreateOrGetConversationAsync(
        CreateConversationRequest request,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<ConversationDto>> GetConversationsAsync(
        PaginationQuery pagination,
        CancellationToken cancellationToken = default);

    Task<ConversationDto> GetConversationByIdAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task DeleteConversationAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<MessageDto>> GetMessagesAsync(
        Guid conversationId,
        MessageHistoryQuery query,
        CancellationToken cancellationToken = default);

    Task<MessageDto> SendMessageAsync(
        Guid conversationId,
        SendMessageRequest request,
        CancellationToken cancellationToken = default);

    Task<MessageDto> SendMediaMessageAsync(
        Guid conversationId,
        string? content,
        Guid? replyToMessageId,
        Guid? clientMessageId,
        IReadOnlyList<IFormFile> files,
        CancellationToken cancellationToken = default);

    Task DeleteMessageAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default);

    Task<MarkReadResultDto> MarkConversationAsReadAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task<MarkDeliveredResultDto> MarkMessageDeliveredAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default);

    Task<UnreadCountDto> GetTotalUnreadCountAsync(CancellationToken cancellationToken = default);
}
