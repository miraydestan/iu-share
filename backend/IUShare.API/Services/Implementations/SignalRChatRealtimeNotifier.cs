using IUShare.API.DTOs.Messaging;
using IUShare.API.Hubs;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.SignalR;

namespace IUShare.API.Services.Implementations;

public sealed class SignalRChatRealtimeNotifier(
    IHubContext<ChatHub> hubContext,
    ILogger<SignalRChatRealtimeNotifier> logger) : IChatRealtimeNotifier
{
    public async Task NotifyMessageReceivedAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDto message,
        string lastMessagePreview,
        CancellationToken cancellationToken = default)
    {
        var userIds = ResolveDistinctUserIds(participantUserIds);
        if (userIds.Count == 0)
        {
            return;
        }

        try
        {
            await hubContext.Clients.Users(userIds)
                .SendAsync(ChatHub.ReceiveMessageEvent, message, cancellationToken);

            var update = new ConversationUpdatedEventDto(
                message.ConversationId,
                message.CreatedAtUtc,
                lastMessagePreview,
                message.SenderId);

            await hubContext.Clients.Users(userIds)
                .SendAsync(ChatHub.ConversationUpdatedEvent, update, cancellationToken);
        }
        catch (Exception ex)
        {
            // DB write already succeeded; never fail the API request due to transient SignalR transport errors.
            logger.LogWarning(
                ex,
                "Failed to broadcast SignalR ReceiveMessage event for conversation {ConversationId}.",
                message.ConversationId);
        }
    }

    public async Task NotifyMessagesReadAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessagesReadEventDto payload,
        CancellationToken cancellationToken = default)
    {
        var userIds = ResolveDistinctUserIds(participantUserIds);
        if (userIds.Count == 0)
        {
            return;
        }

        try
        {
            await hubContext.Clients.Users(userIds)
                .SendAsync(ChatHub.MessagesReadEvent, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "Failed to broadcast SignalR MessagesRead event for conversation {ConversationId}.",
                payload.ConversationId);
        }
    }

    public async Task NotifyMessageDeliveredAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDeliveredEventDto payload,
        CancellationToken cancellationToken = default)
    {
        var userIds = ResolveDistinctUserIds(participantUserIds);
        if (userIds.Count == 0)
        {
            return;
        }

        try
        {
            await hubContext.Clients.Users(userIds)
                .SendAsync(ChatHub.MessageDeliveredEvent, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "Failed to broadcast SignalR MessageDelivered event for message {MessageId}.",
                payload.MessageId);
        }
    }

    public async Task NotifyMessageDeletedAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDeletedEventDto payload,
        CancellationToken cancellationToken = default)
    {
        var userIds = ResolveDistinctUserIds(participantUserIds);
        if (userIds.Count == 0)
        {
            return;
        }

        try
        {
            await hubContext.Clients.Users(userIds)
                .SendAsync(ChatHub.MessageDeletedEvent, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "Failed to broadcast SignalR MessageDeleted event for message {MessageId}.",
                payload.MessageId);
        }
    }

    public async Task NotifyConversationDeletedAsync(
        Guid userId,
        ConversationDeletedEventDto payload,
        CancellationToken cancellationToken = default)
    {
        if (userId == Guid.Empty)
        {
            return;
        }

        try
        {
            await hubContext.Clients.User(userId.ToString())
                .SendAsync(ChatHub.ConversationDeletedEvent, payload, cancellationToken);
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "Failed to broadcast SignalR ConversationDeleted event for conversation {ConversationId}.",
                payload.ConversationId);
        }
    }

    private static List<string> ResolveDistinctUserIds(IReadOnlyCollection<Guid> userIds) =>
        userIds
            .Where(id => id != Guid.Empty)
            .Distinct()
            .Select(id => id.ToString())
            .ToList();
}
