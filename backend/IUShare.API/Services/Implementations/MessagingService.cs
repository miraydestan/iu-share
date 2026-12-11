using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Messaging;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class MessagingService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IChatRealtimeNotifier realtimeNotifier,
    INotificationDispatcher notificationDispatcher,
    INotificationRealtimeNotifier notificationRealtimeNotifier,
    IFileStorageService fileStorage,
    IOptions<StorageOptions> storageOptions) : IMessagingService
{
    private const string PhotoPreviewLabel = "Fotoğraf";

    public async Task EnsureParticipantAccessAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);
    }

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
            .Select(l => new
            {
                l.Id,
                l.OwnerId,
                l.Status,
                OwnerIsActive = l.Owner.IsActive && l.Owner.DeletedAtUtc == null
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId == currentUserId)
        {
            throw new ValidationException(
                "listingId",
                "You cannot start a conversation on your own listing.");
        }

        await EnsureUsersNotBlockedAsync(
            currentUserId,
            listing.OwnerId,
            "Engelleme nedeniyle bu kullanıcıyla yeni mesajlaşma başlatılamaz.",
            cancellationToken);

        var existingConversation = await dbContext.Conversations
            .FirstOrDefaultAsync(
                c => c.ListingId == listing.Id && c.ParticipantUserId == currentUserId,
                cancellationToken);

        if (existingConversation is not null)
        {
            if (existingConversation.ParticipantDeletedAtUtc.HasValue && listing.OwnerIsActive)
            {
                existingConversation.ParticipantDeletedAtUtc = null;
                await dbContext.SaveChangesAsync(cancellationToken);
            }

            var existingDto = await LoadConversationDtoAsync(existingConversation.Id, currentUserId, cancellationToken);
            return new CreateOrGetConversationResult(existingDto, Created: false);
        }

        if (!listing.OwnerIsActive)
        {
            throw new ConflictException("Bu ilanın sahibi hesabını sildiği için yeni sohbet başlatılamaz.");
        }

        if (listing.Status is ListingStatus.Archived or ListingStatus.Cancelled)
        {
            // Keep archived/cancelled listings non-enumerable for non-owners and prevent new conversations.
            throw new NotFoundException("Listing not found.");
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

            var racedConversation = await dbContext.Conversations
                .FirstAsync(
                    c => c.ListingId == listing.Id && c.ParticipantUserId == currentUserId,
                    cancellationToken);

            if (racedConversation.ParticipantDeletedAtUtc.HasValue)
            {
                racedConversation.ParticipantDeletedAtUtc = null;
                await dbContext.SaveChangesAsync(cancellationToken);
            }

            var racedDto = await LoadConversationDtoAsync(racedConversation.Id, currentUserId, cancellationToken);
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
            .Where(c =>
                (c.ListingOwnerId == currentUserId && c.OwnerDeletedAtUtc == null) ||
                (c.ParticipantUserId == currentUserId && c.ParticipantDeletedAtUtc == null));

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

    public async Task DeleteConversationAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var conversation = await dbContext.Conversations
            .FirstOrDefaultAsync(c => c.Id == conversationId, cancellationToken)
            ?? throw new NotFoundException("Conversation not found.");

        if (conversation.ListingOwnerId != currentUserId && conversation.ParticipantUserId != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this conversation.");
        }

        var utcNow = DateTime.UtcNow;
        var modified = false;

        if (conversation.ListingOwnerId == currentUserId)
        {
            if (!conversation.OwnerDeletedAtUtc.HasValue)
            {
                conversation.OwnerDeletedAtUtc = utcNow;
                modified = true;
            }
        }
        else if (!conversation.ParticipantDeletedAtUtc.HasValue)
        {
            conversation.ParticipantDeletedAtUtc = utcNow;
            modified = true;
        }

        if (modified)
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        await realtimeNotifier.NotifyConversationDeletedAsync(
            currentUserId,
            new ConversationDeletedEventDto(conversationId, currentUserId),
            cancellationToken);
    }

    public async Task<PagedResponse<MessageDto>> GetMessagesAsync(
        Guid conversationId,
        MessageHistoryQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var (page, pageSize) = query.Normalize();

        var baseQuery = dbContext.Messages
            .AsNoTracking()
            .Where(m => m.ConversationId == conversationId && !m.IsDeleted);

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var orderedQuery = query.LatestFirst
            ? baseQuery.OrderByDescending(m => m.CreatedAtUtc).ThenByDescending(m => m.Id)
            : baseQuery.OrderBy(m => m.CreatedAtUtc).ThenBy(m => m.Id);

        var pageEntities = await orderedQuery
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Include(m => m.Sender)
            .Include(m => m.ReplyToMessage)
                .ThenInclude(r => r!.Sender)
            .Include(m => m.Attachments)
            .ToListAsync(cancellationToken);

        if (query.LatestFirst)
        {
            pageEntities.Reverse();
        }

        var items = pageEntities.Select(MapMessageToDto).ToList();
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

        var conversation = await LoadOwnedOrParticipatedConversationAsync(
            conversationId,
            currentUserId,
            cancellationToken);

        await ValidateReplyTargetAsync(conversationId, request.ReplyToMessageId, cancellationToken);

        if (request.ClientMessageId.HasValue && request.ClientMessageId.Value != Guid.Empty)
        {
            var existing = await TryFindMessageByClientIdAsync(
                conversationId,
                currentUserId,
                request.ClientMessageId.Value,
                cancellationToken);
            if (existing is not null)
            {
                return existing;
            }
        }

        var utcNow = DateTime.UtcNow;
        var message = new Message
        {
            ConversationId = conversationId,
            SenderId = currentUserId,
            ReplyToMessageId = request.ReplyToMessageId,
            ClientMessageId = request.ClientMessageId is { } cid && cid != Guid.Empty ? cid : null,
            Content = trimmedContent,
            HasAttachments = false,
            IsRead = false,
            CreatedAtUtc = utcNow
        };

        var recipientId = conversation.ListingOwnerId == currentUserId
            ? conversation.ParticipantUserId
            : conversation.ListingOwnerId;

        await EnsureRecipientActiveAsync(recipientId, withRowShareLock: false, cancellationToken);
        await EnsureUsersNotBlockedAsync(
            currentUserId,
            recipientId,
            "Engelleme nedeniyle bu kullanıcıya mesaj gönderilemez.",
            cancellationToken);

        var senderName = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == currentUserId)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(cancellationToken);

        var preview = BuildPreview(trimmedContent, hasAttachments: false);
        var notificationText = NotificationTemplates.NewMessage(senderName);

        try
        {
            await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

            await EnsureRecipientActiveAsync(recipientId, withRowShareLock: true, cancellationToken);

            dbContext.Messages.Add(message);
            conversation.LastMessageAtUtc = utcNow;
            conversation.OwnerDeletedAtUtc = null;
            conversation.ParticipantDeletedAtUtc = null;

            await notificationDispatcher.StageAsync(
                new Notification
                {
                    UserId = recipientId,
                    ActorUserId = currentUserId,
                    Type = NotificationType.NewMessage,
                    Title = notificationText.Title,
                    Body = notificationText.Body,
                    ReferenceType = "Conversation",
                    ReferenceId = conversation.Id,
                    DeduplicationKey = $"msg:{message.Id:N}"
                },
                cancellationToken);

            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (
            message.ClientMessageId.HasValue &&
            ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            dbContext.Entry(message).State = EntityState.Detached;
            var deduplicated = await TryFindMessageByClientIdAsync(
                conversationId,
                currentUserId,
                message.ClientMessageId.Value,
                cancellationToken);
            if (deduplicated is not null)
            {
                return deduplicated;
            }

            throw;
        }

        await notificationDispatcher.PublishStagedAsync(cancellationToken);

        var dto = await LoadMessageDtoByIdAsync(message.Id, cancellationToken);
        await realtimeNotifier.NotifyMessageReceivedAsync(
            [conversation.ListingOwnerId, conversation.ParticipantUserId],
            dto,
            preview,
            cancellationToken);

        return dto;
    }

    public async Task<MessageDto> SendMediaMessageAsync(
        Guid conversationId,
        string? content,
        Guid? replyToMessageId,
        Guid? clientMessageId,
        IReadOnlyList<IFormFile> files,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var storageCfg = storageOptions.Value;

        if (files is null || files.Count == 0)
        {
            throw new ValidationException("files", "At least one image attachment is required.");
        }

        if (files.Count > storageCfg.MaxAttachmentsPerMessage)
        {
            throw new ValidationException(
                "files",
                $"You can send at most {storageCfg.MaxAttachmentsPerMessage} images per message.");
        }

        var trimmedContent = content?.Trim() ?? string.Empty;
        if (trimmedContent.Length > 2000)
        {
            throw new ValidationException("content", "Message content must not exceed 2000 characters.");
        }

        var conversation = await LoadOwnedOrParticipatedConversationAsync(
            conversationId,
            currentUserId,
            cancellationToken);

        await ValidateReplyTargetAsync(conversationId, replyToMessageId, cancellationToken);

        var normalizedClientId = clientMessageId is { } cid && cid != Guid.Empty ? cid : (Guid?)null;
        if (normalizedClientId.HasValue)
        {
            var existing = await TryFindMessageByClientIdAsync(
                conversationId,
                currentUserId,
                normalizedClientId.Value,
                cancellationToken);
            if (existing is not null)
            {
                return existing;
            }
        }

        var mediaRecipientId = conversation.ListingOwnerId == currentUserId
            ? conversation.ParticipantUserId
            : conversation.ListingOwnerId;
        await EnsureRecipientActiveAsync(mediaRecipientId, withRowShareLock: false, cancellationToken);
        await EnsureUsersNotBlockedAsync(
            currentUserId,
            mediaRecipientId,
            "Engelleme nedeniyle bu kullanıcıya mesaj gönderilemez.",
            cancellationToken);

        // Validate every image (extension, MIME, size, binary magic bytes) before writing anything to storage.
        var validatedFiles = new List<(IFormFile File, ValidatedImageFile Meta)>(files.Count);
        foreach (var file in files)
        {
            var meta = await MediaFileValidator.ValidateImageAsync(
                file,
                storageCfg.MaxMessageAttachmentBytes,
                "files",
                cancellationToken);
            validatedFiles.Add((file, meta));
        }

        var savedKeys = new List<string>(validatedFiles.Count);
        var attachments = new List<MessageAttachment>(validatedFiles.Count);
        var utcNow = DateTime.UtcNow;

        var message = new Message
        {
            Id = Guid.CreateVersion7(),
            ConversationId = conversationId,
            SenderId = currentUserId,
            ReplyToMessageId = replyToMessageId,
            ClientMessageId = normalizedClientId,
            Content = trimmedContent,
            HasAttachments = true,
            IsRead = false,
            CreatedAtUtc = utcNow
        };

        try
        {
            foreach (var (file, meta) in validatedFiles)
            {
                await using var rawStream = file.OpenReadStream();
                await using var sanitizedStream = await ImageMetadataSanitizer.StripMetadataAsync(
                    rawStream,
                    meta.CanonicalContentType,
                    "files",
                    cancellationToken);
                var stored = await fileStorage.SaveAsync(
                    MediaStoragePaths.BuildMessageCategoryDirectory(conversationId),
                    sanitizedStream,
                    meta.CanonicalExtension,
                    cancellationToken);

                savedKeys.Add(stored.StorageKey);
                attachments.Add(new MessageAttachment
                {
                    Id = Guid.CreateVersion7(),
                    MessageId = message.Id,
                    ConversationId = conversationId,
                    UploaderId = currentUserId,
                    StorageKey = stored.StorageKey,
                    OriginalFileName = meta.SanitizedFileName,
                    ContentType = meta.CanonicalContentType,
                    FileSizeBytes = stored.SizeBytes,
                    CreatedAtUtc = utcNow
                });
            }

            var recipientId = conversation.ListingOwnerId == currentUserId
                ? conversation.ParticipantUserId
                : conversation.ListingOwnerId;

            var senderName = await dbContext.Users
                .AsNoTracking()
                .Where(u => u.Id == currentUserId)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync(cancellationToken);

            var preview = BuildPreview(trimmedContent, hasAttachments: true);
            var notificationText = NotificationTemplates.NewMessage(senderName);

            await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

            await EnsureRecipientActiveAsync(recipientId, withRowShareLock: true, cancellationToken);

            dbContext.Messages.Add(message);
            dbContext.MessageAttachments.AddRange(attachments);
            conversation.LastMessageAtUtc = utcNow;
            conversation.OwnerDeletedAtUtc = null;
            conversation.ParticipantDeletedAtUtc = null;

            await notificationDispatcher.StageAsync(
                new Notification
                {
                    UserId = recipientId,
                    ActorUserId = currentUserId,
                    Type = NotificationType.NewMessage,
                    Title = notificationText.Title,
                    Body = notificationText.Body,
                    ReferenceType = "Conversation",
                    ReferenceId = conversation.Id,
                    DeduplicationKey = $"msg:{message.Id:N}"
                },
                cancellationToken);

            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);

            await notificationDispatcher.PublishStagedAsync(cancellationToken);

            var dto = await LoadMessageDtoByIdAsync(message.Id, cancellationToken);
            await realtimeNotifier.NotifyMessageReceivedAsync(
                [conversation.ListingOwnerId, conversation.ParticipantUserId],
                dto,
                preview,
                cancellationToken);

            return dto;
        }
        catch (DbUpdateException ex) when (
            normalizedClientId.HasValue &&
            ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            foreach (var key in savedKeys)
            {
                await fileStorage.DeleteAsync(key, CancellationToken.None);
            }

            dbContext.Entry(message).State = EntityState.Detached;
            foreach (var attachment in attachments)
            {
                dbContext.Entry(attachment).State = EntityState.Detached;
            }

            var deduplicated = await TryFindMessageByClientIdAsync(
                conversationId,
                currentUserId,
                normalizedClientId.Value,
                cancellationToken);
            if (deduplicated is not null)
            {
                return deduplicated;
            }

            throw;
        }
        catch
        {
            foreach (var key in savedKeys)
            {
                await fileStorage.DeleteAsync(key, CancellationToken.None);
            }

            throw;
        }
    }

    public async Task DeleteMessageAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var participants = await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var message = await dbContext.Messages
            .Include(m => m.Attachments)
            .FirstOrDefaultAsync(
                m => m.Id == messageId && m.ConversationId == conversationId && !m.IsDeleted,
                cancellationToken)
            ?? throw new NotFoundException("Message not found.");

        if (message.SenderId != currentUserId)
        {
            throw new ForbiddenException("Only the message sender can delete this message.");
        }

        var attachmentKeysToDelete = message.Attachments
            .Select(a => a.StorageKey)
            .Where(k => !string.IsNullOrWhiteSpace(k))
            .ToList();

        DateTime? latestRemainingAt;
        string? latestPreview;

        await using (var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            message.IsDeleted = true;
            message.DeletedAtUtc = DateTime.UtcNow;
            await dbContext.SaveChangesAsync(cancellationToken);

            var latestRemaining = await dbContext.Messages
                .AsNoTracking()
                .Where(m => m.ConversationId == conversationId && !m.IsDeleted)
                .OrderByDescending(m => m.CreatedAtUtc)
                .ThenByDescending(m => m.Id)
                .Select(m => new { m.CreatedAtUtc, m.Content, m.HasAttachments })
                .FirstOrDefaultAsync(cancellationToken);

            latestRemainingAt = latestRemaining?.CreatedAtUtc;
            latestPreview = latestRemaining is null
                ? null
                : BuildPreview(latestRemaining.Content, latestRemaining.HasAttachments);

            var conversation = await dbContext.Conversations
                .FirstAsync(c => c.Id == conversationId, cancellationToken);
            conversation.LastMessageAtUtc = latestRemainingAt;

            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
        }

        // Remove physical attachment files only after database commit succeeds and strictly within conversation scope.
        foreach (var storageKey in attachmentKeysToDelete)
        {
            if (MediaStoragePaths.IsValidMessageAttachmentStorageKey(conversationId, storageKey))
            {
                await fileStorage.DeleteAsync(storageKey, CancellationToken.None);
            }
        }

        await realtimeNotifier.NotifyMessageDeletedAsync(
            [participants.ListingOwnerId, participants.ParticipantUserId],
            new MessageDeletedEventDto(
                conversationId,
                messageId,
                currentUserId,
                latestRemainingAt,
                latestPreview),
            cancellationToken);
    }

    public async Task<MarkReadResultDto> MarkConversationAsReadAsync(
        Guid conversationId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var participants = await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var utcNow = DateTime.UtcNow;

        var markedCount = await dbContext.Messages
            .Where(m => m.ConversationId == conversationId &&
                        m.SenderId != currentUserId &&
                        !m.IsRead &&
                        !m.IsDeleted)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(m => m.IsRead, true)
                    .SetProperty(m => m.ReadAtUtc, utcNow)
                    .SetProperty(m => m.DeliveredAtUtc, m => m.DeliveredAtUtc ?? utcNow),
                cancellationToken);

        if (markedCount > 0)
        {
            var markedNotifs = await dbContext.Notifications
                .Where(n => n.UserId == currentUserId &&
                            n.Type == NotificationType.NewMessage &&
                            n.ReferenceType == "Conversation" &&
                            n.ReferenceId == conversationId &&
                            !n.IsRead)
                .ExecuteUpdateAsync(
                    setters => setters
                        .SetProperty(n => n.IsRead, true)
                        .SetProperty(n => n.ReadAtUtc, utcNow),
                    cancellationToken);

            await realtimeNotifier.NotifyMessagesReadAsync(
                [participants.ListingOwnerId, participants.ParticipantUserId],
                new MessagesReadEventDto(conversationId, currentUserId, utcNow, markedCount),
                cancellationToken);

            if (markedNotifs > 0)
            {
                var unreadNotificationCount = await dbContext.Notifications
                    .AsNoTracking()
                    .CountAsync(n => n.UserId == currentUserId && !n.IsRead, cancellationToken);
                await notificationRealtimeNotifier.NotifyUnreadCountAsync(
                    currentUserId,
                    unreadNotificationCount,
                    cancellationToken);
            }
        }

        return new MarkReadResultDto(markedCount, markedCount > 0 ? utcNow : null);
    }

    public async Task<MarkDeliveredResultDto> MarkMessageDeliveredAsync(
        Guid conversationId,
        Guid messageId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var participants = await EnsureParticipantAsync(conversationId, currentUserId, cancellationToken);

        var utcNow = DateTime.UtcNow;

        var updated = await dbContext.Messages
            .Where(m => m.Id == messageId &&
                        m.ConversationId == conversationId &&
                        m.SenderId != currentUserId &&
                        !m.IsDeleted &&
                        m.DeliveredAtUtc == null)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(m => m.DeliveredAtUtc, utcNow),
                cancellationToken);

        if (updated > 0)
        {
            await realtimeNotifier.NotifyMessageDeliveredAsync(
                [participants.ListingOwnerId, participants.ParticipantUserId],
                new MessageDeliveredEventDto(conversationId, messageId, currentUserId, utcNow),
                cancellationToken);
            return new MarkDeliveredResultDto(true, utcNow);
        }

        return new MarkDeliveredResultDto(false, null);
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
                     ((m.Conversation.ListingOwnerId == currentUserId && m.Conversation.OwnerDeletedAtUtc == null) ||
                      (m.Conversation.ParticipantUserId == currentUserId && m.Conversation.ParticipantDeletedAtUtc == null)),
                cancellationToken);

        return new UnreadCountDto(count);
    }

    private async Task EnsureRecipientActiveAsync(
        Guid recipientId,
        bool withRowShareLock,
        CancellationToken cancellationToken)
    {
        bool isActiveRecipient;
        if (withRowShareLock && dbContext.Database.IsNpgsql())
        {
            isActiveRecipient = await dbContext.Users
                .FromSqlInterpolated(
                    $"""
                    SELECT * FROM users
                    WHERE id = {recipientId} AND is_active = TRUE AND deleted_at_utc IS NULL
                    FOR SHARE
                    """)
                .AsNoTracking()
                .AnyAsync(cancellationToken);
        }
        else
        {
            isActiveRecipient = await dbContext.Users
                .AsNoTracking()
                .AnyAsync(
                    u => u.Id == recipientId && u.IsActive && u.DeletedAtUtc == null,
                    cancellationToken);
        }

        if (!isActiveRecipient)
        {
            throw new ConflictException("Bu kullanıcı hesabını sildiği için mesaj gönderilemez.");
        }
    }

    private async Task<Conversation> LoadOwnedOrParticipatedConversationAsync(
        Guid conversationId,
        Guid currentUserId,
        CancellationToken cancellationToken)
    {
        var conversation = await dbContext.Conversations
            .Include(c => c.Listing)
            .FirstOrDefaultAsync(c => c.Id == conversationId, cancellationToken)
            ?? throw new NotFoundException("Conversation not found.");

        if (conversation.ListingOwnerId != currentUserId && conversation.ParticipantUserId != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this conversation.");
        }

        return conversation;
    }

    private async Task ValidateReplyTargetAsync(
        Guid conversationId,
        Guid? replyToMessageId,
        CancellationToken cancellationToken)
    {
        if (!replyToMessageId.HasValue)
        {
            return;
        }

        if (replyToMessageId.Value == Guid.Empty)
        {
            throw new ValidationException("replyToMessageId", "ReplyToMessageId must be a valid message ID.");
        }

        var replyTarget = await dbContext.Messages
            .AsNoTracking()
            .Where(m => m.Id == replyToMessageId.Value)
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

    private async Task<(Guid ListingOwnerId, Guid ParticipantUserId)> EnsureParticipantAsync(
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

        return (participants.ListingOwnerId, participants.ParticipantUserId);
    }

    private async Task<MessageDto?> TryFindMessageByClientIdAsync(
        Guid conversationId,
        Guid senderId,
        Guid clientMessageId,
        CancellationToken cancellationToken)
    {
        var existingId = await dbContext.Messages
            .AsNoTracking()
            .Where(m => m.ConversationId == conversationId &&
                        m.SenderId == senderId &&
                        m.ClientMessageId == clientMessageId)
            .Select(m => (Guid?)m.Id)
            .FirstOrDefaultAsync(cancellationToken);

        return existingId.HasValue
            ? await LoadMessageDtoByIdAsync(existingId.Value, cancellationToken)
            : null;
    }

    private async Task<MessageDto> LoadMessageDtoByIdAsync(
        Guid messageId,
        CancellationToken cancellationToken)
    {
        var entity = await dbContext.Messages
            .AsNoTracking()
            .Where(m => m.Id == messageId)
            .Include(m => m.Sender)
            .Include(m => m.ReplyToMessage)
                .ThenInclude(r => r!.Sender)
            .Include(m => m.Attachments)
            .FirstAsync(cancellationToken);

        return MapMessageToDto(entity);
    }

    private static MessageDto MapMessageToDto(Message m)
    {
        var status = m.IsRead
            ? "Read"
            : m.DeliveredAtUtc.HasValue
                ? "Delivered"
                : "Sent";

        var attachments = m.Attachments
            .OrderBy(a => a.CreatedAtUtc)
            .ThenBy(a => a.Id)
            .Select(a => new MessageAttachmentDto(
                a.Id,
                $"/api/media/attachments/{a.Id}",
                a.OriginalFileName,
                a.ContentType,
                a.FileSizeBytes,
                a.CreatedAtUtc))
            .ToList();

        return new MessageDto(
            m.Id,
            m.ConversationId,
            m.SenderId,
            m.Sender.FullName,
            m.Content,
            m.IsRead,
            m.ReadAtUtc,
            m.ReplyToMessageId,
            m.ReplyToMessage is null
                ? null
                : new ReplyMessagePreviewDto(
                    m.ReplyToMessage.Id,
                    m.ReplyToMessage.SenderId,
                    m.ReplyToMessage.Sender.FullName,
                    m.ReplyToMessage.IsDeleted
                        ? null
                        : string.IsNullOrWhiteSpace(m.ReplyToMessage.Content) && m.ReplyToMessage.HasAttachments
                            ? PhotoPreviewLabel
                            : m.ReplyToMessage.Content,
                    m.ReplyToMessage.IsDeleted),
            m.CreatedAtUtc,
            status,
            m.DeliveredAtUtc,
            m.ClientMessageId,
            attachments);
    }

    private static string BuildPreview(string content, bool hasAttachments)
    {
        if (string.IsNullOrWhiteSpace(content))
        {
            return hasAttachments ? PhotoPreviewLabel : string.Empty;
        }

        return content.Length > 120 ? content[..117] + "..." : content;
    }

    private async Task EnsureUsersNotBlockedAsync(
        Guid userA,
        Guid userB,
        string errorMessage,
        CancellationToken cancellationToken)
    {
        var isBlocked = await dbContext.UserBlocks
            .AsNoTracking()
            .AnyAsync(
                b => (b.BlockerUserId == userA && b.BlockedUserId == userB) ||
                     (b.BlockerUserId == userB && b.BlockedUserId == userA),
                cancellationToken);

        if (isBlocked)
        {
            throw new ConflictException(errorMessage);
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
                .Select(m => m.Content != "" ? m.Content : (m.HasAttachments ? PhotoPreviewLabel : ""))
                .FirstOrDefault(),
            c.LastMessageAtUtc,
            c.Messages.Count(m => !m.IsRead && !m.IsDeleted && m.SenderId != currentUserId),
            c.CreatedAtUtc,
            c.UpdatedAtUtc));
}
