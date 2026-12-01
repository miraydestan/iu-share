using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;

namespace IUShare.API.Services.Interfaces;

public interface IMessagingService
{
    Task<CreateOrGetConversationResult> CreateOrGetConversationAsync(
        CreateConversationRequest request,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<ConversationDto>> GetConversationsAsync(
        PaginationQuery pagination,
        CancellationToken cancellationToken = default);

    Task<ConversationDto> GetConversationByIdAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<MessageDto>> GetMessagesAsync(
        Guid conversationId,
        PaginationQuery pagination,
        CancellationToken cancellationToken = default);

    Task<MessageDto> SendMessageAsync(
        Guid conversationId,
        SendMessageRequest request,
        CancellationToken cancellationToken = default);

    Task DeleteMessageAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default);

    Task<MarkReadResultDto> MarkConversationAsReadAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default);

    Task<UnreadCountDto> GetTotalUnreadCountAsync(CancellationToken cancellationToken = default);
}
