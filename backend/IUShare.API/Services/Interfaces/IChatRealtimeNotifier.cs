using IUShare.API.DTOs.Messaging;

namespace IUShare.API.Services.Interfaces;

public interface IChatRealtimeNotifier
{
    Task NotifyMessageReceivedAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDto message,
        string lastMessagePreview,
        CancellationToken cancellationToken = default);

    Task NotifyMessagesReadAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessagesReadEventDto payload,
        CancellationToken cancellationToken = default);

    Task NotifyMessageDeliveredAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDeliveredEventDto payload,
        CancellationToken cancellationToken = default);

    Task NotifyMessageDeletedAsync(
        IReadOnlyCollection<Guid> participantUserIds,
        MessageDeletedEventDto payload,
        CancellationToken cancellationToken = default);

    Task NotifyConversationDeletedAsync(
        Guid userId,
        ConversationDeletedEventDto payload,
        CancellationToken cancellationToken = default);
}
