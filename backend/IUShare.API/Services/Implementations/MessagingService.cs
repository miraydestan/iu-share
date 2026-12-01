using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class MessagingService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext) : IMessagingService
{
    public async Task<CreateOrGetConversationResult> CreateOrGetConversationAsync(
        CreateConversationRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (request.ListingId == Guid.Empty)
        {
            throw new ValidationException("listingId", "ListingId is required.");
        }

        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == request.ListingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId == currentUserId)
        {
            throw new ValidationException(
                "listingId",
                "You cannot start a conversation on your own listing.");
        }

        var existingId = await dbContext.Conversations
            .AsNoTracking()
            .Where(c => c.ListingId == listing.Id && c.ParticipantUserId == currentUserId)
            .Select(c => (Guid?)c.Id)
            .FirstOrDefaultAsync(cancellationToken);

        if (existingId.HasValue)
        {
            var existingDto = await LoadConversationDtoAsync(existingId.Value, currentUserId, cancellationToken);
            return new CreateOrGetConversationResult(existingDto, Created: false);
        }

        var conversation = new Conversation
        {
            ListingId = listing.Id,
            ListingOwnerId = listing.OwnerId,
            ParticipantUserId = currentUserId
        };

        dbContext.Conversations.Add(conversation);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            var createdDto = await LoadConversationDtoAsync(conversation.Id, currentUserId, cancellationToken);
            return new CreateOrGetConversationResult(createdDto, Created: true);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            dbContext.Entry(conversation).State = EntityState.Detached;

            var racedId = await dbContext.Conversations
                .AsNoTracking()
                .Where(c => c.ListingId == listing.Id && c.ParticipantUserId == currentUserId)
                .Select(c => c.Id)
                .FirstAsync(cancellationToken);

            var racedDto = await LoadConversationDtoAsync(racedId, currentUserId, cancellationToken);
            return new CreateOrGetConversationResult(racedDto, Created: false);
        }
    }

    public async Task<PagedResponse<ConversationDto>> GetConversationsAsync(
        PaginationQuery pagination,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var (page, pageSize) = pagination.Normalize();

        var baseQuery = dbContext.Conversations
            .AsNoTracking()
            .Where(c => c.ListingOwnerId == currentUserId || c.ParticipantUserId == currentUserId);

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var items = await ProjectConversationDtos(
                baseQuery
                    .OrderByDescending(c => c.LastMessageAtUtc ?? c.CreatedAtUtc)
                    .ThenByDescending(c => c.Id)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize),
                currentUserId)
            .ToListAsync(cancellationToken);

        return PagedResponse<ConversationDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<ConversationDto> GetConversationByIdAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        return await LoadConversationDtoAsync(conversationId, currentUserId, cancellationToken);
    }

    public async Task<PagedResponse<MessageDto>> GetMessagesAsync(
        Guid conversationId,
        PaginationQuery pagination,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var (page, pageSize) = pagination.Normalize();

        var query = dbContext.Messages
            .AsNoTracking()
            .Where(m => m.ConversationId == conversationId && !m.IsDeleted);

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .OrderBy(m => m.CreatedAtUtc)
            .ThenBy(m => m.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(m => new MessageDto(
                m.Id,
                m.ConversationId,
                m.SenderId,
                m.Sender.FullName,
                m.Content,
                m.IsRead,
                m.ReadAtUtc,
                m.ReplyToMessageId,
                m.ReplyToMessage == null
                    ? null
                    : new ReplyMessagePreviewDto(
                        m.ReplyToMessage.Id,
                        m.ReplyToMessage.SenderId,
                        m.ReplyToMessage.Sender.FullName,
                        m.ReplyToMessage.IsDeleted ? null : m.ReplyToMessage.Content,
                        m.ReplyToMessage.IsDeleted),
                m.CreatedAtUtc))
            .ToListAsync(cancellationToken);

        return PagedResponse<MessageDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<MessageDto> SendMessageAsync(
        Guid conversationId,
        SendMessageRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (string.IsNullOrWhiteSpace(request.Content))
        {
            throw new ValidationException("content", "Message content cannot be blank.");
        }

        var trimmedContent = request.Content.Trim();
        if (trimmedContent.Length > 2000)
        {
            throw new ValidationException("content", "Message content must not exceed 2000 characters.");
        }

        var conversation = await dbContext.Conversations
            .Include(c => c.Listing)
            .FirstOrDefaultAsync(c => c.Id == conversationId, cancellationToken)
            ?? throw new NotFoundException("Conversation not found.");

        if (conversation.ListingOwnerId != currentUserId && conversation.ParticipantUserId != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this conversation.");
        }

        if (request.ReplyToMessageId.HasValue)
        {
            if (request.ReplyToMessageId.Value == Guid.Empty)
            {
                throw new ValidationException("replyToMessageId", "ReplyToMessageId must be a valid message ID.");
            }

            var replyTarget = await dbContext.Messages
                .AsNoTracking()
                .Where(m => m.Id == request.ReplyToMessageId.Value)
                .Select(m => new { m.Id, m.ConversationId, m.IsDeleted })
                .FirstOrDefaultAsync(cancellationToken);

            if (replyTarget is null || replyTarget.ConversationId != conversationId)
            {
                throw new ValidationException(
                    "replyToMessageId",
                    "The replied-to message does not belong to this conversation.");
            }

            if (replyTarget.IsDeleted)
            {
                throw new ValidationException(
                    "replyToMessageId",
                    "Cannot reply to a deleted message.");
            }
        }

        var utcNow = DateTime.UtcNow;

        var message = new Message
        {
            ConversationId = conversationId,
            SenderId = currentUserId,
            ReplyToMessageId = request.ReplyToMessageId,
            Content = trimmedContent,
            IsRead = false,
            CreatedAtUtc = utcNow
        };

        var recipientId = conversation.ListingOwnerId == currentUserId
            ? conversation.ParticipantUserId
            : conversation.ListingOwnerId;

        var preview = trimmedContent.Length > 120
            ? trimmedContent[..117] + "..."
            : trimmedContent;

        var notificationTitle = $"New message about {conversation.Listing.Title}";
        if (notificationTitle.Length > 160)
        {
            notificationTitle = notificationTitle[..157] + "...";
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        dbContext.Messages.Add(message);
        conversation.LastMessageAtUtc = utcNow;

        dbContext.Notifications.Add(new Notification
        {
            UserId = recipientId,
            ActorUserId = currentUserId,
            Type = NotificationType.NewMessage,
            Title = notificationTitle,
            Body = preview,
            ReferenceType = "Conversation",
            ReferenceId = conversation.Id
        });

        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);

        return await dbContext.Messages
            .AsNoTracking()
            .Where(m => m.Id == message.Id)
            .Select(m => new MessageDto(
                m.Id,
                m.ConversationId,
                m.SenderId,
                m.Sender.FullName,
                m.Content,
                m.IsRead,
                m.ReadAtUtc,
                m.ReplyToMessageId,
                m.ReplyToMessage == null
                    ? null
                    : new ReplyMessagePreviewDto(
                        m.ReplyToMessage.Id,
                        m.ReplyToMessage.SenderId,
                        m.ReplyToMessage.Sender.FullName,
                        m.ReplyToMessage.IsDeleted ? null : m.ReplyToMessage.Content,
                        m.ReplyToMessage.IsDeleted),
                m.CreatedAtUtc))
            .FirstAsync(cancellationToken);
    }

    public async Task DeleteMessageAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var message = await dbContext.Messages
            .FirstOrDefaultAsync(
                m => m.Id == messageId && m.ConversationId == conversationId && !m.IsDeleted,
                cancellationToken)
            ?? throw new NotFoundException("Message not found.");

        if (message.SenderId != currentUserId)
        {
            throw new ForbiddenException("Only the message sender can delete this message.");
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        message.IsDeleted = true;
        message.DeletedAtUtc = DateTime.UtcNow;
        await dbContext.SaveChangesAsync(cancellationToken);

        var latestRemainingAt = await dbContext.Messages
            .AsNoTracking()
            .Where(m => m.ConversationId == conversationId && !m.IsDeleted)
            .OrderByDescending(m => m.CreatedAtUtc)
            .Select(m => (DateTime?)m.CreatedAtUtc)
            .FirstOrDefaultAsync(cancellationToken);

        var conversation = await dbContext.Conversations
            .FirstAsync(c => c.Id == conversationId, cancellationToken);
        conversation.LastMessageAtUtc = latestRemainingAt;

        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
    }

    public async Task<MarkReadResultDto> MarkConversationAsReadAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var utcNow = DateTime.UtcNow;

        var markedCount = await dbContext.Messages
            .Where(m => m.ConversationId == conversationId &&
                        m.SenderId != currentUserId &&
                        !m.IsRead &&
                        !m.IsDeleted)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(m => m.IsRead, true)
                    .SetProperty(m => m.ReadAtUtc, utcNow),
                cancellationToken);

        return new MarkReadResultDto(markedCount);
    }

    public async Task<UnreadCountDto> GetTotalUnreadCountAsync(CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var count = await dbContext.Messages
            .AsNoTracking()
            .CountAsync(
                m => !m.IsRead &&
                     !m.IsDeleted &&
                     m.SenderId != currentUserId &&
                     (m.Conversation.ListingOwnerId == currentUserId ||
                      m.Conversation.ParticipantUserId == currentUserId),
                cancellationToken);

        return new UnreadCountDto(count);
    }

    private async Task EnsureParticipantAsync(
        Guid conversationId,
        Guid currentUserId,
        CancellationToken cancellationToken)
    {
        var participants = await dbContext.Conversations
            .AsNoTracking()
            .Where(c => c.Id == conversationId)
            .Select(c => new { c.ListingOwnerId, c.ParticipantUserId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Conversation not found.");

        if (participants.ListingOwnerId != currentUserId && participants.ParticipantUserId != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this conversation.");
        }
    }

    private async Task<ConversationDto> LoadConversationDtoAsync(
        Guid conversationId,
        Guid currentUserId,
        CancellationToken cancellationToken) =>
        await ProjectConversationDtos(
                dbContext.Conversations.AsNoTracking().Where(c => c.Id == conversationId),
                currentUserId)
            .FirstOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException("Conversation not found.");

    private static IQueryable<ConversationDto> ProjectConversationDtos(
        IQueryable<Conversation> query,
        Guid currentUserId) =>
        query.Select(c => new ConversationDto(
            c.Id,
            c.ListingId,
            new ConversationListingDto(
                c.Listing.Id,
                c.Listing.Title,
                c.Listing.Type,
                c.Listing.Status,
                c.Listing.Price,
                c.Listing.Currency,
                c.Listing.IsFree,
                c.Listing.DurationText,
                c.Listing.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.DisplayOrder)
                    .Select(i => i.ImageUrl)
                    .FirstOrDefault(),
                c.Listing.IsDeleted),
            new ConversationParticipantDto(
                c.ListingOwner.Id,
                c.ListingOwner.FullName,
                c.ListingOwner.Faculty,
                c.ListingOwner.AvatarUrl),
            new ConversationParticipantDto(
                c.ParticipantUser.Id,
                c.ParticipantUser.FullName,
                c.ParticipantUser.Faculty,
                c.ParticipantUser.AvatarUrl),
            c.ListingOwnerId == currentUserId
                ? new ConversationParticipantDto(
                    c.ParticipantUser.Id,
                    c.ParticipantUser.FullName,
                    c.ParticipantUser.Faculty,
                    c.ParticipantUser.AvatarUrl)
                : new ConversationParticipantDto(
                    c.ListingOwner.Id,
                    c.ListingOwner.FullName,
                    c.ListingOwner.Faculty,
                    c.ListingOwner.AvatarUrl),
            c.Messages
                .Where(m => !m.IsDeleted)
                .OrderByDescending(m => m.CreatedAtUtc)
                .ThenByDescending(m => m.Id)
                .Select(m => m.Content)
                .FirstOrDefault(),
            c.LastMessageAtUtc,
            c.Messages.Count(m => !m.IsRead && !m.IsDeleted && m.SenderId != currentUserId),
            c.CreatedAtUtc,
            c.UpdatedAtUtc));
}
