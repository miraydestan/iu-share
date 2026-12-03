using IUShare.API.DTOs.Messaging;
using IUShare.API.Exceptions;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace IUShare.API.Hubs;

[Authorize]
public sealed class ChatHub(
    IMessagingService messagingService,
    ICurrentUserContext currentUserContext,
    ISignalRRateLimiter signalRRateLimiter,
    ILogger<ChatHub> logger) : Hub
{
    public const string HubRoute = "/hubs/chat";
    public const string ReceiveMessageEvent = "ReceiveMessage";
    public const string MessagesReadEvent = "MessagesRead";
    public const string MessageDeliveredEvent = "MessageDelivered";
    public const string MessageDeletedEvent = "MessageDeleted";
    public const string ConversationUpdatedEvent = "ConversationUpdated";
    public const string ConversationDeletedEvent = "ConversationDeleted";

    public static string GetConversationGroupName(Guid conversationId) => $"conversation:{conversationId:N}";

    public override async Task OnConnectedAsync()
    {
        if (string.IsNullOrWhiteSpace(Context.UserIdentifier) ||
            !Guid.TryParse(Context.UserIdentifier, out var userId) ||
            userId == Guid.Empty)
        {
            logger.LogWarning("Rejected SignalR connection without valid authenticated user identifier.");
            Context.Abort();
            return;
        }

        await base.OnConnectedAsync();
    }

    public async Task JoinConversation(Guid conversationId)
    {
        try
        {
            await messagingService.EnsureParticipantAccessAsync(conversationId, Context.ConnectionAborted);
            await Groups.AddToGroupAsync(
                Context.ConnectionId,
                GetConversationGroupName(conversationId),
                Context.ConnectionAborted);
        }
        catch (ApiException ex)
        {
            throw new HubException(ex.Message);
        }
    }

    public async Task LeaveConversation(Guid conversationId)
    {
        await Groups.RemoveFromGroupAsync(
            Context.ConnectionId,
            GetConversationGroupName(conversationId),
            Context.ConnectionAborted);
    }

    public async Task<MessageDto> SendMessage(Guid conversationId, SendMessageRequest request)
    {
        try
        {
            var userId = await currentUserContext.GetRequiredUserIdAsync(Context.ConnectionAborted);
            if (!signalRRateLimiter.TryAcquireSendMessage(userId))
            {
                logger.LogWarning(
                    "SignalR SendMessage rate limit exceeded for user {UserId} in conversation {ConversationId}.",
                    userId,
                    conversationId);
                throw new HubException("Rate limit exceeded. Please wait before sending more messages.");
            }

            return await messagingService.SendMessageAsync(
                conversationId,
                request,
                Context.ConnectionAborted);
        }
        catch (ApiException ex)
        {
            throw new HubException(ex.Message);
        }
    }

    public async Task<MarkReadResultDto> MarkAsRead(Guid conversationId)
    {
        try
        {
            return await messagingService.MarkConversationAsReadAsync(
                conversationId,
                Context.ConnectionAborted);
        }
        catch (ApiException ex)
        {
            throw new HubException(ex.Message);
        }
    }

    public async Task<MarkDeliveredResultDto> AcknowledgeDelivered(Guid conversationId, Guid messageId)
    {
        try
        {
            return await messagingService.MarkMessageDeliveredAsync(
                conversationId,
                messageId,
                Context.ConnectionAborted);
        }
        catch (ApiException ex)
        {
            throw new HubException(ex.Message);
        }
    }
}
