using IUShare.API.Data;
using IUShare.API.DTOs.Borrowing;
using IUShare.API.DTOs.Common;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class BorrowService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    INotificationDispatcher notificationDispatcher) : IBorrowService
{
    private const string CompetingRejectionSystemNote =
        "Automatically rejected because another request for this listing was approved.";

    public async Task<BorrowRequestDto> CreateRequestAsync(
        CreateBorrowRequestRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateCreateRequest(request);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Lock the parent listing row first so concurrent CreateRequestAsync and ApproveRequestAsync
        // (and listing updates/deletions) serialize cleanly with zero stray Pending requests.
        await LockListingRowAsync(request.ListingId, cancellationToken);

        var listing = await dbContext.Listings
            .AsNoTracking()
            .FirstOrDefaultAsync(l => l.Id == request.ListingId && !l.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.Type == ListingType.Sale)
        {
            throw new ValidationException(
                "listingId",
                "Sale listings do not support borrow or rental requests.");
        }

        if (listing.Status != ListingStatus.Active)
        {
            throw new ConflictException(
                $"Cannot create a borrow request while listing status is '{listing.Status}'.");
        }

        if (listing.OwnerId == currentUserId)
        {
            throw new ValidationException(
                "listingId",
                "You cannot create a borrow request or lending offer on your own listing.");
        }

        var hasActiveTransaction = await dbContext.BorrowTransactions
            .AsNoTracking()
            .AnyAsync(
                bt => bt.ListingId == listing.Id &&
                      bt.Status != BorrowTransactionStatus.Returned &&
                      bt.Status != BorrowTransactionStatus.Cancelled,
                cancellationToken);

        if (hasActiveTransaction)
        {
            throw new ConflictException("This listing already has an active borrow or rental transaction.");
        }

        Guid borrowerId;
        Guid lenderId;
        if (listing.Type == ListingType.Rent)
        {
            borrowerId = currentUserId;
            lenderId = listing.OwnerId;
        }
        else
        {
            // BorrowNeed: listing owner is the student needing the item; current user is offering to lend it.
            borrowerId = listing.OwnerId;
            lenderId = currentUserId;
        }

        var isBlocked = await dbContext.UserBlocks
            .AsNoTracking()
            .AnyAsync(
                b => (b.BlockerUserId == borrowerId && b.BlockedUserId == lenderId) ||
                     (b.BlockerUserId == lenderId && b.BlockedUserId == borrowerId),
                cancellationToken);

        if (isBlocked)
        {
            throw new ConflictException("Engelleme nedeniyle bu kullanıcıya talep gönderilemez.");
        }

        var duplicatePending = await dbContext.BorrowRequests
            .AsNoTracking()
            .AnyAsync(
                br => br.ListingId == listing.Id &&
                      br.BorrowerId == borrowerId &&
                      br.LenderId == lenderId &&
                      br.Status == BorrowRequestStatus.Pending,
                cancellationToken);

        if (duplicatePending)
        {
            throw new ConflictException("A pending request already exists for this listing.");
        }

        var borrowRequest = new BorrowRequest
        {
            ListingId = listing.Id,
            BorrowerId = borrowerId,
            LenderId = lenderId,
            InitiatedByUserId = currentUserId,
            Status = BorrowRequestStatus.Pending,
            RequestedStartDateUtc = request.RequestedStartDateUtc,
            RequestedEndDateUtc = request.RequestedEndDateUtc,
            RequestedDurationDays = request.RequestedDurationDays,
            RequestedDurationText = NormalizeOptional(request.RequestedDurationText),
            Message = NormalizeOptional(request.Message)
        };

        var actorName = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == currentUserId)
            .Select(u => u.FullName)
            .FirstOrDefaultAsync(cancellationToken);

        var notifText = NotificationTemplates.BorrowRequestReceived(listing.Type, listing.Title, actorName);

        dbContext.BorrowRequests.Add(borrowRequest);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = listing.OwnerId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowRequestReceived,
            Title = notifText.Title,
            Body = notifText.Body,
            ReferenceType = "BorrowRequest",
            ReferenceId = borrowRequest.Id,
            DeduplicationKey = $"borrow-req-received:{borrowRequest.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException("A pending request already exists for this listing.");
        }

        return await LoadRequestDtoAsync(borrowRequest.Id, cancellationToken);
    }

    public async Task<BorrowRequestDto> GetRequestByIdAsync(
        Guid requestId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var dto = await LoadRequestDtoOrDefaultAsync(requestId, cancellationToken)
            ?? throw new NotFoundException("Borrow request not found.");

        if (dto.Borrower.Id != currentUserId && dto.Lender.Id != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this borrow request.");
        }

        return dto;
    }

    public async Task<PagedResponse<BorrowRequestDto>> GetRequestsForListingAsync(
        Guid listingId,
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can view all requests for this listing.");
        }

        return await QueryRequestsAsync(
            dbContext.BorrowRequests.AsNoTracking().Where(br => br.ListingId == listingId),
            query,
            cancellationToken);
    }

    public async Task<PagedResponse<BorrowRequestDto>> GetRequestsAsBorrowerAsync(
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        return await QueryRequestsAsync(
            dbContext.BorrowRequests.AsNoTracking().Where(br => br.BorrowerId == currentUserId),
            query,
            cancellationToken);
    }

    public async Task<PagedResponse<BorrowRequestDto>> GetRequestsAsLenderAsync(
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        return await QueryRequestsAsync(
            dbContext.BorrowRequests.AsNoTracking().Where(br => br.LenderId == currentUserId),
            query,
            cancellationToken);
    }

    public async Task<BorrowApprovalResultDto> ApproveRequestAsync(
        Guid requestId,
        ApproveBorrowRequestRequest? request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        // Enforce ownership/counterparty authorization BEFORE exposing listing deletion, type, or status.
        var requestMeta = await dbContext.BorrowRequests
            .AsNoTracking()
            .Where(br => br.Id == requestId)
            .Select(br => new
            {
                br.Id,
                br.ListingId,
                br.InitiatedByUserId,
                ListingOwnerId = br.Listing.OwnerId
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Borrow request not found.");

        if (requestMeta.InitiatedByUserId == currentUserId || requestMeta.ListingOwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner (counterparty) can approve this request.");
        }

        await using var dbTransaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Acquire exclusive row lock on the parent listing first so concurrent CreateRequestAsync,
        // ApproveRequestAsync, and listing mutations serialize cleanly without stray Pending requests.
        await LockListingRowAsync(requestMeta.ListingId, cancellationToken);

        var borrowRequest = await dbContext.BorrowRequests
            .Include(br => br.Listing)
            .FirstOrDefaultAsync(br => br.Id == requestId, cancellationToken)
            ?? throw new NotFoundException("Borrow request not found.");

        var listing = borrowRequest.Listing;

        // Re-verify authorization inside the transaction (defense in depth).
        if (borrowRequest.InitiatedByUserId == currentUserId || listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner (counterparty) can approve this request.");
        }

        if (listing.IsDeleted)
        {
            throw new ConflictException("Cannot approve a request for a deleted listing.");
        }

        if (listing.Type == ListingType.Sale)
        {
            throw new ConflictException("Sale listings cannot be approved for borrow transactions.");
        }

        BorrowValidator.ValidateApproveRequest(request, listing.Type);

        if (borrowRequest.Status != BorrowRequestStatus.Pending)
        {
            throw new ConflictException(
                $"Cannot approve a borrow request with status '{borrowRequest.Status}'.");
        }

        if (listing.Status != ListingStatus.Active)
        {
            throw new ConflictException(
                $"Cannot approve a borrow request because the listing is currently '{listing.Status}'.");
        }

        var hasActiveTransaction = await dbContext.BorrowTransactions
            .AnyAsync(
                bt => bt.ListingId == listing.Id &&
                      bt.Status != BorrowTransactionStatus.Returned &&
                      bt.Status != BorrowTransactionStatus.Cancelled,
                cancellationToken);

        if (hasActiveTransaction)
        {
            throw new ConflictException("This listing already has an active borrow or rental transaction.");
        }

        var utcNow = DateTime.UtcNow;

        borrowRequest.Status = BorrowRequestStatus.Approved;
        borrowRequest.ResponseNote = NormalizeOptional(request?.ResponseNote);
        borrowRequest.RespondedAtUtc = utcNow;

        listing.Status = ListingStatus.Reserved;

        decimal? agreedPrice = listing.Type == ListingType.Rent
            ? request?.AgreedPrice ?? listing.Price
            : null;

        var borrowTransaction = new BorrowTransaction
        {
            BorrowRequestId = borrowRequest.Id,
            ListingId = listing.Id,
            Status = BorrowTransactionStatus.AwaitingHandover,
            AgreedPrice = agreedPrice,
            Currency = listing.Currency,
            HandoverLocation = NormalizeOptional(request?.HandoverLocation) ?? listing.Location,
            DueDateUtc = request?.DueDateUtc ?? borrowRequest.RequestedEndDateUtc,
            Notes = NormalizeOptional(request?.Notes)
        };

        dbContext.BorrowTransactions.Add(borrowTransaction);

        var approvedText = NotificationTemplates.BorrowRequestApproved(listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = borrowRequest.InitiatedByUserId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowRequestApproved,
            Title = approvedText.Title,
            Body = approvedText.Body,
            ReferenceType = "BorrowTransaction",
            ReferenceId = borrowTransaction.Id,
            DeduplicationKey = $"borrow-req-approved:{borrowRequest.Id:N}"
        });

        var competingRequests = await dbContext.BorrowRequests
            .Where(br => br.ListingId == listing.Id &&
                         br.Id != borrowRequest.Id &&
                         br.Status == BorrowRequestStatus.Pending)
            .ToListAsync(cancellationToken);

        var competingRejectedText = NotificationTemplates.BorrowRequestRejectedCompeting(listing.Title);
        foreach (var competing in competingRequests)
        {
            competing.Status = BorrowRequestStatus.Rejected;
            competing.ResponseNote = CompetingRejectionSystemNote;
            competing.RespondedAtUtc = utcNow;

            await notificationDispatcher.StageAsync(new Notification
            {
                UserId = competing.InitiatedByUserId,
                ActorUserId = currentUserId,
                Type = NotificationType.BorrowRequestRejected,
                Title = competingRejectedText.Title,
                Body = competingRejectedText.Body,
                ReferenceType = "BorrowRequest",
                ReferenceId = competing.Id,
                DeduplicationKey = $"borrow-req-rejected:{competing.Id:N}"
            });
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await dbTransaction.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException(
                "This borrow request was modified concurrently. Please refresh and try again.");
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException(
                "Another active transaction was already created for this listing.");
        }

        var requestDto = await LoadRequestDtoAsync(borrowRequest.Id, cancellationToken);
        var transactionDto = await LoadTransactionDtoAsync(borrowTransaction.Id, cancellationToken);

        return new BorrowApprovalResultDto(requestDto, transactionDto, competingRequests.Count);
    }

    public async Task<BorrowRequestDto> RejectRequestAsync(
        Guid requestId,
        RejectBorrowRequestRequest? request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateNotes(request?.ResponseNote, "responseNote", 500);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var borrowRequest = await dbContext.BorrowRequests
            .Include(br => br.Listing)
            .FirstOrDefaultAsync(br => br.Id == requestId, cancellationToken)
            ?? throw new NotFoundException("Borrow request not found.");

        if (borrowRequest.InitiatedByUserId == currentUserId || borrowRequest.Listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner (counterparty) can reject this request.");
        }

        if (borrowRequest.Status != BorrowRequestStatus.Pending)
        {
            throw new ConflictException(
                $"Cannot reject a borrow request with status '{borrowRequest.Status}'.");
        }

        borrowRequest.Status = BorrowRequestStatus.Rejected;
        borrowRequest.ResponseNote = NormalizeOptional(request?.ResponseNote);
        borrowRequest.RespondedAtUtc = DateTime.UtcNow;

        var rejectedText = NotificationTemplates.BorrowRequestRejected(borrowRequest.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = borrowRequest.InitiatedByUserId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowRequestRejected,
            Title = rejectedText.Title,
            Body = rejectedText.Body,
            ReferenceType = "BorrowRequest",
            ReferenceId = borrowRequest.Id,
            DeduplicationKey = $"borrow-req-rejected:{borrowRequest.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This borrow request was modified concurrently. Please refresh and try again.");
        }

        return await LoadRequestDtoAsync(borrowRequest.Id, cancellationToken);
    }

    public async Task<BorrowRequestDto> CancelRequestAsync(
        Guid requestId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var borrowRequest = await dbContext.BorrowRequests
            .Include(br => br.Listing)
            .FirstOrDefaultAsync(br => br.Id == requestId, cancellationToken)
            ?? throw new NotFoundException("Borrow request not found.");

        if (borrowRequest.InitiatedByUserId != currentUserId)
        {
            throw new ForbiddenException("Only the student who initiated this request can cancel it.");
        }

        if (borrowRequest.Status != BorrowRequestStatus.Pending)
        {
            throw new ConflictException(
                $"Cannot cancel a borrow request with status '{borrowRequest.Status}'.");
        }

        borrowRequest.Status = BorrowRequestStatus.Cancelled;

        var counterpartyId = borrowRequest.BorrowerId == currentUserId
            ? borrowRequest.LenderId
            : borrowRequest.BorrowerId;

        var cancelledText = NotificationTemplates.BorrowRequestCancelled(borrowRequest.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = counterpartyId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowRequestCancelled,
            Title = cancelledText.Title,
            Body = cancelledText.Body,
            ReferenceType = "BorrowRequest",
            ReferenceId = borrowRequest.Id,
            DeduplicationKey = $"borrow-req-cancelled:{borrowRequest.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This borrow request was modified concurrently. Please refresh and try again.");
        }

        return await LoadRequestDtoAsync(borrowRequest.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> GetTransactionByIdAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var dto = await LoadTransactionDtoOrDefaultAsync(transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (dto.Borrower.Id != currentUserId && dto.Lender.Id != currentUserId)
        {
            throw new ForbiddenException("You are not a participant in this borrow transaction.");
        }

        return dto;
    }

    public async Task<PagedResponse<BorrowTransactionDto>> GetTransactionHistoryAsync(
        BorrowTransactionFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateTransactionFilterQuery(query);
        var (page, pageSize) = query.Normalize();

        IQueryable<BorrowTransaction> q = dbContext.BorrowTransactions.AsNoTracking();

        var roleFilter = query.Role?.Trim().ToLowerInvariant();
        q = roleFilter switch
        {
            "borrower" => q.Where(bt => bt.BorrowRequest.BorrowerId == currentUserId),
            "lender" => q.Where(bt => bt.BorrowRequest.LenderId == currentUserId),
            null or "" => q.Where(bt =>
                bt.BorrowRequest.BorrowerId == currentUserId ||
                bt.BorrowRequest.LenderId == currentUserId),
            _ => throw new ValidationException("role", "Role filter must be 'borrower' or 'lender'.")
        };

        if (query.Status.HasValue)
        {
            q = q.Where(bt => bt.Status == query.Status.Value);
        }

        var totalCount = await q.CountAsync(cancellationToken);

        var items = await ProjectTransactionDtos(
                q.OrderByDescending(bt => bt.CreatedAtUtc)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize))
            .ToListAsync(cancellationToken);

        return PagedResponse<BorrowTransactionDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<BorrowTransactionDto> RecordHandoverAsync(
        Guid transactionId,
        RecordHandoverRequest? request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateHandoverRequest(request);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transaction.BorrowRequest.LenderId != currentUserId)
        {
            throw new ForbiddenException("Only the lender can record item handover.");
        }

        if (transaction.Status != BorrowTransactionStatus.AwaitingHandover)
        {
            throw new ConflictException(
                $"Cannot record handover when transaction status is '{transaction.Status}'.");
        }

        var utcNow = DateTime.UtcNow;
        transaction.Status = BorrowTransactionStatus.Borrowed;
        transaction.HandedOverAtUtc = utcNow;

        if (!string.IsNullOrWhiteSpace(request?.HandoverLocation))
        {
            transaction.HandoverLocation = request.HandoverLocation.Trim();
        }

        if (request?.DueDateUtc is not null)
        {
            transaction.DueDateUtc = request.DueDateUtc;
        }
        else if (transaction.DueDateUtc is null)
        {
            var durationDays = transaction.BorrowRequest.RequestedDurationDays ?? transaction.Listing.DurationDays;
            if (durationDays is > 0)
            {
                transaction.DueDateUtc = utcNow.AddDays(durationDays.Value);
            }
        }

        if (!string.IsNullOrWhiteSpace(request?.Notes))
        {
            transaction.Notes = request.Notes.Trim();
        }

        var handoverText = NotificationTemplates.BorrowHandedOver(transaction.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = transaction.BorrowRequest.BorrowerId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowHandedOver,
            Title = handoverText.Title,
            Body = handoverText.Body,
            ReferenceType = "BorrowTransaction",
            ReferenceId = transaction.Id,
            DeduplicationKey = $"borrow-handover:{transaction.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> ConfirmReceiptAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transaction.BorrowRequest.BorrowerId != currentUserId)
        {
            throw new ForbiddenException("Only the borrower can confirm receipt of the item.");
        }

        if (transaction.Status != BorrowTransactionStatus.Borrowed)
        {
            throw new ConflictException(
                $"Cannot confirm receipt when transaction status is '{transaction.Status}'.");
        }

        if (transaction.BorrowerConfirmedReceiptAtUtc.HasValue)
        {
            throw new ConflictException("Receipt has already been confirmed.");
        }

        transaction.BorrowerConfirmedReceiptAtUtc = DateTime.UtcNow;

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> RequestReturnAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transaction.BorrowRequest.BorrowerId != currentUserId)
        {
            throw new ForbiddenException("Only the borrower can request item return.");
        }

        if (transaction.Status is not (BorrowTransactionStatus.Borrowed or BorrowTransactionStatus.Overdue))
        {
            throw new ConflictException(
                $"Cannot request return when transaction status is '{transaction.Status}'.");
        }

        transaction.Status = BorrowTransactionStatus.ReturnRequested;
        transaction.ReturnRequestedAtUtc = DateTime.UtcNow;

        var returnReqText = NotificationTemplates.BorrowReturnRequested(transaction.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = transaction.BorrowRequest.LenderId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowReturnRequested,
            Title = returnReqText.Title,
            Body = returnReqText.Body,
            ReferenceType = "BorrowTransaction",
            ReferenceId = transaction.Id,
            DeduplicationKey = $"borrow-return-req:{transaction.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> ConfirmReturnAsync(
        Guid transactionId,
        ConfirmReturnRequest? request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateNotes(request?.Notes, "notes", 1000);

        var transactionMeta = await dbContext.BorrowTransactions
            .AsNoTracking()
            .Where(bt => bt.Id == transactionId)
            .Select(bt => new { bt.Id, bt.ListingId, bt.BorrowRequest.LenderId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transactionMeta.LenderId != currentUserId)
        {
            throw new ForbiddenException("Only the lender can confirm item return.");
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockListingRowAsync(transactionMeta.ListingId, cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transaction.BorrowRequest.LenderId != currentUserId)
        {
            throw new ForbiddenException("Only the lender can confirm item return.");
        }

        if (transaction.Status is not (BorrowTransactionStatus.Borrowed
            or BorrowTransactionStatus.Overdue
            or BorrowTransactionStatus.ReturnRequested
            or BorrowTransactionStatus.Disputed))
        {
            throw new ConflictException(
                $"Cannot confirm return when transaction status is '{transaction.Status}'.");
        }

        var utcNow = DateTime.UtcNow;
        if (transaction.HandedOverAtUtc.HasValue && utcNow < transaction.HandedOverAtUtc.Value)
        {
            utcNow = transaction.HandedOverAtUtc.Value;
        }

        transaction.Status = BorrowTransactionStatus.Returned;
        transaction.ReturnedAtUtc = utcNow;

        if (!string.IsNullOrWhiteSpace(request?.Notes))
        {
            transaction.Notes = request.Notes.Trim();
        }

        // Rent listings become Active again; BorrowNeed listings become Completed once fulfilled.
        if (!transaction.Listing.IsDeleted)
        {
            transaction.Listing.Status = transaction.Listing.Type == ListingType.Rent
                ? ListingStatus.Active
                : ListingStatus.Completed;
        }

        var returnedText = NotificationTemplates.BorrowReturned(transaction.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = transaction.BorrowRequest.BorrowerId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowReturned,
            Title = returnedText.Title,
            Body = returnedText.Body,
            ReferenceType = "BorrowTransaction",
            ReferenceId = transaction.Id,
            DeduplicationKey = $"borrow-returned:{transaction.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> CancelTransactionAsync(
        Guid transactionId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var transactionMeta = await dbContext.BorrowTransactions
            .AsNoTracking()
            .Where(bt => bt.Id == transactionId)
            .Select(bt => new
            {
                bt.Id,
                bt.ListingId,
                bt.BorrowRequest.BorrowerId,
                bt.BorrowRequest.LenderId
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transactionMeta.BorrowerId != currentUserId && transactionMeta.LenderId != currentUserId)
        {
            throw new ForbiddenException("Only a transaction participant can cancel this transaction.");
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Maintain consistent parent-first lock ordering across all listing-mutating operations.
        await LockListingRowAsync(transactionMeta.ListingId, cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        var isBorrower = transaction.BorrowRequest.BorrowerId == currentUserId;
        var isLender = transaction.BorrowRequest.LenderId == currentUserId;
        if (!isBorrower && !isLender)
        {
            throw new ForbiddenException("Only a transaction participant can cancel this transaction.");
        }

        if (transaction.Status != BorrowTransactionStatus.AwaitingHandover)
        {
            throw new ConflictException(
                "A borrow transaction can only be cancelled while in 'AwaitingHandover' status.");
        }

        transaction.Status = BorrowTransactionStatus.Cancelled;

        if (!transaction.Listing.IsDeleted && transaction.Listing.Status == ListingStatus.Reserved)
        {
            transaction.Listing.Status = ListingStatus.Active;
        }

        var counterpartyId = isBorrower
            ? transaction.BorrowRequest.LenderId
            : transaction.BorrowRequest.BorrowerId;

        var txCancelledText = NotificationTemplates.BorrowTransactionCancelled(transaction.Listing.Title);
        await notificationDispatcher.StageAsync(new Notification
        {
            UserId = counterpartyId,
            ActorUserId = currentUserId,
            Type = NotificationType.BorrowRequestCancelled,
            Title = txCancelledText.Title,
            Body = txCancelledText.Body,
            ReferenceType = "BorrowTransaction",
            ReferenceId = transaction.Id,
            DeduplicationKey = $"borrow-tx-cancelled:{transaction.Id:N}"
        });

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> UpdateTransactionStatusAsync(
        Guid transactionId,
        UpdateBorrowTransactionStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (!Enum.IsDefined(request.Status))
        {
            throw new ValidationException("status", "Invalid borrow transaction status.");
        }

        BorrowValidator.ValidateNotes(request.Notes, "notes", 1000);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        var isBorrower = transaction.BorrowRequest.BorrowerId == currentUserId;
        var isLender = transaction.BorrowRequest.LenderId == currentUserId;
        if (!isBorrower && !isLender)
        {
            throw new ForbiddenException("You are not a participant in this borrow transaction.");
        }

        switch (request.Status)
        {
            case BorrowTransactionStatus.Overdue:
                if (!isLender)
                {
                    throw new ForbiddenException("Only the lender can mark a transaction as overdue.");
                }

                if (transaction.Status != BorrowTransactionStatus.Borrowed)
                {
                    throw new ConflictException(
                        $"Cannot transition transaction from '{transaction.Status}' to 'Overdue'.");
                }

                transaction.Status = BorrowTransactionStatus.Overdue;
                var overdueText = NotificationTemplates.BorrowOverdue(transaction.Listing.Title);
                await notificationDispatcher.StageAsync(new Notification
                {
                    UserId = transaction.BorrowRequest.BorrowerId,
                    ActorUserId = currentUserId,
                    Type = NotificationType.BorrowOverdue,
                    Title = overdueText.Title,
                    Body = overdueText.Body,
                    ReferenceType = "BorrowTransaction",
                    ReferenceId = transaction.Id,
                    DeduplicationKey = $"borrow-overdue:{transaction.Id:N}"
                });
                break;

            case BorrowTransactionStatus.Disputed:
                if (transaction.Status is not (BorrowTransactionStatus.Borrowed
                    or BorrowTransactionStatus.Overdue
                    or BorrowTransactionStatus.ReturnRequested))
                {
                    throw new ConflictException(
                        $"Cannot transition transaction from '{transaction.Status}' to 'Disputed'.");
                }

                transaction.Status = BorrowTransactionStatus.Disputed;
                var disputeCounterpartyId = isBorrower
                    ? transaction.BorrowRequest.LenderId
                    : transaction.BorrowRequest.BorrowerId;
                var disputedText = NotificationTemplates.BorrowDisputed(transaction.Listing.Title);
                await notificationDispatcher.StageAsync(new Notification
                {
                    UserId = disputeCounterpartyId,
                    ActorUserId = currentUserId,
                    Type = NotificationType.System,
                    Title = disputedText.Title,
                    Body = disputedText.Body,
                    ReferenceType = "BorrowTransaction",
                    ReferenceId = transaction.Id,
                    DeduplicationKey = $"borrow-disputed:{transaction.Id:N}"
                });
                break;

            default:
                throw new ConflictException(
                    $"Status '{request.Status}' must be triggered via its dedicated workflow endpoint.");
        }

        if (!string.IsNullOrWhiteSpace(request.Notes))
        {
            transaction.Notes = request.Notes.Trim();
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    public async Task<BorrowTransactionDto> ResolveDisputeAsync(
        Guid transactionId,
        ResolveBorrowDisputeRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        BorrowValidator.ValidateResolveDisputeRequest(request);

        var transactionMeta = await dbContext.BorrowTransactions
            .AsNoTracking()
            .Where(bt => bt.Id == transactionId)
            .Select(bt => new
            {
                bt.Id,
                bt.ListingId,
                bt.BorrowRequest.LenderId,
                bt.BorrowRequest.BorrowerId
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        var isLender = transactionMeta.LenderId == currentUserId;
        var isBorrower = transactionMeta.BorrowerId == currentUserId;
        if (isBorrower)
        {
            throw new ForbiddenException("Borrowers cannot resolve their own disputed transactions.");
        }

        var isAdmin = !isLender && await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == currentUserId && u.IsActive && u.Role == UserRole.Admin, cancellationToken);

        if (!isLender && !isAdmin)
        {
            throw new ForbiddenException("Only the lender or an uninvolved administrator can resolve a disputed transaction.");
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockListingRowAsync(transactionMeta.ListingId, cancellationToken);

        var transaction = await dbContext.BorrowTransactions
            .Include(bt => bt.BorrowRequest)
            .Include(bt => bt.Listing)
            .FirstOrDefaultAsync(bt => bt.Id == transactionId, cancellationToken)
            ?? throw new NotFoundException("Borrow transaction not found.");

        if (transaction.Status != BorrowTransactionStatus.Disputed)
        {
            throw new ConflictException(
                $"Only transactions in 'Disputed' status can be resolved (current status: '{transaction.Status}').");
        }

        var utcNow = DateTime.UtcNow;
        if (!string.IsNullOrWhiteSpace(request.Notes))
        {
            transaction.Notes = request.Notes.Trim();
        }

        if (request.ResolutionStatus == BorrowTransactionStatus.Returned)
        {
            if (transaction.HandedOverAtUtc.HasValue && utcNow < transaction.HandedOverAtUtc.Value)
            {
                utcNow = transaction.HandedOverAtUtc.Value;
            }

            transaction.Status = BorrowTransactionStatus.Returned;
            transaction.ReturnedAtUtc = utcNow;

            if (!transaction.Listing.IsDeleted)
            {
                transaction.Listing.Status = transaction.Listing.Type == ListingType.Rent
                    ? ListingStatus.Active
                    : ListingStatus.Completed;
            }

            var resolvedReturnedText = NotificationTemplates.BorrowDisputeResolvedReturned(transaction.Listing.Title);
            await AddDisputeResolutionNotificationsAsync(
                transaction,
                currentUserId,
                NotificationType.BorrowReturned,
                resolvedReturnedText,
                $"borrow-dispute-resolved:{transaction.Id:N}");
        }
        else
        {
            transaction.Status = BorrowTransactionStatus.Cancelled;

            if (!transaction.Listing.IsDeleted && transaction.Listing.Status == ListingStatus.Reserved)
            {
                transaction.Listing.Status = ListingStatus.Active;
            }

            var resolvedCancelledText = NotificationTemplates.BorrowDisputeResolvedCancelled(transaction.Listing.Title);
            await AddDisputeResolutionNotificationsAsync(
                transaction,
                currentUserId,
                NotificationType.System,
                resolvedCancelledText,
                $"borrow-dispute-resolved:{transaction.Id:N}");
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            await notificationDispatcher.PublishStagedAsync(cancellationToken);
        }
        catch (DbUpdateConcurrencyException)
        {
            throw new ConflictException("This transaction was modified concurrently. Please refresh and try again.");
        }

        return await LoadTransactionDtoAsync(transaction.Id, cancellationToken);
    }

    private async Task AddDisputeResolutionNotificationsAsync(
        BorrowTransaction transaction,
        Guid actorUserId,
        NotificationType type,
        NotificationText text,
        string deduplicationKey)
    {
        var recipients = new[] { transaction.BorrowRequest.BorrowerId, transaction.BorrowRequest.LenderId }
            .Where(id => id != actorUserId)
            .Distinct();

        foreach (var recipientId in recipients)
        {
            await notificationDispatcher.StageAsync(new Notification
            {
                UserId = recipientId,
                ActorUserId = actorUserId,
                Type = type,
                Title = text.Title,
                Body = text.Body,
                ReferenceType = "BorrowTransaction",
                ReferenceId = transaction.Id,
                DeduplicationKey = deduplicationKey
            });
        }
    }

    private Task LockListingRowAsync(Guid listingId, CancellationToken cancellationToken) =>
        dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM listings WHERE id = {listingId} FOR UPDATE",
            cancellationToken);

    private async Task<PagedResponse<BorrowRequestDto>> QueryRequestsAsync(
        IQueryable<BorrowRequest> baseQuery,
        BorrowRequestFilterQuery query,
        CancellationToken cancellationToken)
    {
        BorrowValidator.ValidateRequestFilterQuery(query);
        var (page, pageSize) = query.Normalize();

        if (query.Status.HasValue)
        {
            baseQuery = baseQuery.Where(br => br.Status == query.Status.Value);
        }

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var items = await ProjectRequestDtos(
                baseQuery.OrderByDescending(br => br.CreatedAtUtc)
                    .Skip((page - 1) * pageSize)
                    .Take(pageSize))
            .ToListAsync(cancellationToken);

        return PagedResponse<BorrowRequestDto>.Create(items, page, pageSize, totalCount);
    }

    private Task<BorrowRequestDto?> LoadRequestDtoOrDefaultAsync(Guid requestId, CancellationToken cancellationToken) =>
        ProjectRequestDtos(dbContext.BorrowRequests.AsNoTracking().Where(br => br.Id == requestId))
            .FirstOrDefaultAsync(cancellationToken);

    private async Task<BorrowRequestDto> LoadRequestDtoAsync(Guid requestId, CancellationToken cancellationToken) =>
        await LoadRequestDtoOrDefaultAsync(requestId, cancellationToken)
        ?? throw new NotFoundException("Borrow request not found.");

    private Task<BorrowTransactionDto?> LoadTransactionDtoOrDefaultAsync(
        Guid transactionId,
        CancellationToken cancellationToken) =>
        ProjectTransactionDtos(dbContext.BorrowTransactions.AsNoTracking().Where(bt => bt.Id == transactionId))
            .FirstOrDefaultAsync(cancellationToken);

    private async Task<BorrowTransactionDto> LoadTransactionDtoAsync(
        Guid transactionId,
        CancellationToken cancellationToken) =>
        await LoadTransactionDtoOrDefaultAsync(transactionId, cancellationToken)
        ?? throw new NotFoundException("Borrow transaction not found.");

    private static IQueryable<BorrowRequestDto> ProjectRequestDtos(IQueryable<BorrowRequest> query) =>
        query.Select(br => new BorrowRequestDto(
            br.Id,
            br.ListingId,
            new BorrowListingRefDto(
                br.Listing.Id,
                br.Listing.Title,
                br.Listing.Type,
                br.Listing.Status,
                br.Listing.Price,
                br.Listing.Currency,
                br.Listing.Location),
            new BorrowParticipantDto(
                br.Borrower.Id,
                br.Borrower.FullName,
                br.Borrower.Faculty,
                br.Borrower.AvatarUrl),
            new BorrowParticipantDto(
                br.Lender.Id,
                br.Lender.FullName,
                br.Lender.Faculty,
                br.Lender.AvatarUrl),
            br.InitiatedByUserId,
            br.Status,
            br.RequestedStartDateUtc,
            br.RequestedEndDateUtc,
            br.RequestedDurationDays,
            br.RequestedDurationText,
            br.Message,
            br.ResponseNote,
            br.RespondedAtUtc,
            br.Transaction != null ? br.Transaction.Id : null,
            br.CreatedAtUtc,
            br.UpdatedAtUtc));

    private static IQueryable<BorrowTransactionDto> ProjectTransactionDtos(IQueryable<BorrowTransaction> query) =>
        query.Select(bt => new BorrowTransactionDto(
            bt.Id,
            bt.BorrowRequestId,
            bt.ListingId,
            new BorrowListingRefDto(
                bt.Listing.Id,
                bt.Listing.Title,
                bt.Listing.Type,
                bt.Listing.Status,
                bt.Listing.Price,
                bt.Listing.Currency,
                bt.Listing.Location),
            new BorrowParticipantDto(
                bt.BorrowRequest.Borrower.Id,
                bt.BorrowRequest.Borrower.FullName,
                bt.BorrowRequest.Borrower.Faculty,
                bt.BorrowRequest.Borrower.AvatarUrl),
            new BorrowParticipantDto(
                bt.BorrowRequest.Lender.Id,
                bt.BorrowRequest.Lender.FullName,
                bt.BorrowRequest.Lender.Faculty,
                bt.BorrowRequest.Lender.AvatarUrl),
            bt.Status,
            bt.AgreedPrice,
            bt.Currency,
            bt.HandoverLocation,
            bt.DueDateUtc,
            bt.HandedOverAtUtc,
            bt.BorrowerConfirmedReceiptAtUtc,
            bt.ReturnRequestedAtUtc,
            bt.ReturnedAtUtc,
            bt.Notes,
            bt.CreatedAtUtc,
            bt.UpdatedAtUtc));

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();
}
