using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace IUShare.API.Services.Implementations;

public sealed class ListingService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IMemoryCache memoryCache,
    IHttpContextAccessor httpContextAccessor,
    INotificationDispatcher notificationDispatcher) : IListingService
{
    private const string DeletedListingRejectionNote =
        "Automatically rejected because the listing was removed by its owner.";

    private const string InactiveListingRejectionNote =
        "Automatically rejected because the listing is no longer active.";

    private static readonly TimeSpan ViewDedupWindow = TimeSpan.FromMinutes(10);

    public async Task<PagedResponse<ListingSummaryDto>> GetListingsAsync(
        ListingFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        ListingValidator.ValidateFilterQuery(query);
        var (page, pageSize) = query.Normalize();

        var effectiveStatus = query.Status ?? ListingStatus.Active;
        Guid? ownerRestriction = null;

        if (effectiveStatus is ListingStatus.Archived or ListingStatus.Cancelled)
        {
            var currentUserId = await currentUserContext.GetOptionalUserIdAsync(cancellationToken)
                ?? throw new UnauthorizedException(
                    "Authentication is required to view archived or cancelled listings.");

            if (query.OwnerId.HasValue && query.OwnerId.Value != currentUserId)
            {
                throw new ForbiddenException(
                    "Only the listing owner can view archived or cancelled listings.");
            }

            ownerRestriction = currentUserId;
        }

        IQueryable<Listing> q = dbContext.Listings
            .AsNoTracking()
            .Where(l => !l.IsDeleted && l.Status == effectiveStatus);

        if (ownerRestriction.HasValue)
        {
            q = q.Where(l => l.OwnerId == ownerRestriction.Value);
        }

        if (query.Type.HasValue)
        {
            q = q.Where(l => l.Type == query.Type.Value);
        }

        if (query.Category.HasValue)
        {
            q = q.Where(l => l.Category == query.Category.Value);
        }

        if (query.Condition.HasValue)
        {
            q = q.Where(l => l.Condition == query.Condition.Value);
        }

        if (query.IsFree.HasValue)
        {
            q = q.Where(l => l.IsFree == query.IsFree.Value);
        }

        if (query.MinPrice.HasValue)
        {
            q = q.Where(l => l.Price != null && l.Price >= query.MinPrice.Value);
        }

        if (query.MaxPrice.HasValue)
        {
            q = q.Where(l => l.Price != null && l.Price <= query.MaxPrice.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Location))
        {
            var pattern = $"%{EscapeLike(query.Location.Trim())}%";
            q = q.Where(l => EF.Functions.ILike(l.Location, pattern));
        }

        if (!string.IsNullOrWhiteSpace(query.Faculty))
        {
            var pattern = $"%{EscapeLike(query.Faculty.Trim())}%";
            q = q.Where(l => l.Owner.Faculty != null && EF.Functions.ILike(l.Owner.Faculty, pattern));
        }

        if (query.OwnerId.HasValue)
        {
            q = q.Where(l => l.OwnerId == query.OwnerId.Value);
        }

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var pattern = $"%{EscapeLike(query.Search.Trim())}%";
            q = q.Where(l =>
                EF.Functions.ILike(l.Title, pattern) ||
                EF.Functions.ILike(l.Description, pattern) ||
                EF.Functions.ILike(l.Location, pattern));
        }

        var totalCount = await q.CountAsync(cancellationToken);

        var sortKey = query.SortBy?.Trim().ToLowerInvariant() ?? "newest";
        q = sortKey switch
        {
            "oldest" => q.OrderBy(l => l.CreatedAtUtc).ThenBy(l => l.Id),
            "price_asc" => q.OrderBy(l => l.Price == null).ThenBy(l => l.Price).ThenByDescending(l => l.CreatedAtUtc),
            "price_desc" => q.OrderBy(l => l.Price == null).ThenByDescending(l => l.Price).ThenByDescending(l => l.CreatedAtUtc),
            "popularity" => q.OrderByDescending(l => l.ViewCount).ThenByDescending(l => l.CreatedAtUtc),
            _ => q.OrderByDescending(l => l.CreatedAtUtc).ThenByDescending(l => l.Id)
        };

        var items = await q
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(l => new ListingSummaryDto(
                l.Id,
                l.OwnerId,
                l.Title,
                l.Category,
                l.Type,
                l.Status,
                l.Condition,
                l.Price,
                l.Currency,
                l.IsFree,
                l.RentalPeriod,
                l.DurationText,
                l.DurationDays,
                l.Location,
                l.ViewCount,
                l.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.DisplayOrder)
                    .Select(i => i.ImageUrl)
                    .FirstOrDefault(),
                new ListingOwnerDto(
                    l.Owner.Id,
                    l.Owner.FullName,
                    l.Owner.University,
                    l.Owner.Faculty,
                    l.Owner.AvatarUrl,
                    l.Owner.IsVerifiedStudent),
                l.CreatedAtUtc,
                l.UpdatedAtUtc))
            .ToListAsync(cancellationToken);

        return PagedResponse<ListingSummaryDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<ListingDetailDto> GetByIdAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == id && !l.IsDeleted)
            .Select(l => new ListingDetailDto(
                l.Id,
                l.OwnerId,
                l.Title,
                l.Description,
                l.Category,
                l.Type,
                l.Status,
                l.Condition,
                l.Price,
                l.Currency,
                l.IsFree,
                l.RentalPeriod,
                l.DurationText,
                l.DurationDays,
                l.Location,
                l.ViewCount,
                new ListingOwnerDto(
                    l.Owner.Id,
                    l.Owner.FullName,
                    l.Owner.University,
                    l.Owner.Faculty,
                    l.Owner.AvatarUrl,
                    l.Owner.IsVerifiedStudent),
                l.Images
                    .OrderByDescending(i => i.IsPrimary)
                    .ThenBy(i => i.DisplayOrder)
                    .ThenBy(i => i.CreatedAtUtc)
                    .Select(i => new ListingImageDto(
                        i.Id,
                        i.ListingId,
                        i.ImageUrl,
                        i.ContentType,
                        i.FileSizeBytes,
                        i.DisplayOrder,
                        i.IsPrimary,
                        i.CreatedAtUtc))
                    .ToList(),
                l.CreatedAtUtc,
                l.UpdatedAtUtc))
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.Status is ListingStatus.Archived or ListingStatus.Cancelled)
        {
            var currentUserId = await currentUserContext.GetOptionalUserIdAsync(cancellationToken);
            if (currentUserId != listing.OwnerId)
            {
                throw new NotFoundException("Listing not found.");
            }
        }

        return listing;
    }

    public async Task<ListingViewCountResponse> IncrementViewCountAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == id &&
                        !l.IsDeleted &&
                        l.Status != ListingStatus.Archived &&
                        l.Status != ListingStatus.Cancelled)
            .Select(l => new { l.Id, l.OwnerId, l.ViewCount })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        var currentUserId = await currentUserContext.GetOptionalUserIdAsync(cancellationToken);
        if (currentUserId.HasValue && currentUserId.Value == listing.OwnerId)
        {
            return new ListingViewCountResponse(id, listing.ViewCount);
        }

        var viewerKey = currentUserId.HasValue
            ? $"user:{currentUserId.Value:N}"
            : $"ip:{httpContextAccessor.HttpContext?.Connection.RemoteIpAddress?.ToString() ?? "anonymous"}";
        var cacheKey = $"listing-view:{id:N}:{viewerKey}";

        if (memoryCache.TryGetValue(cacheKey, out _))
        {
            return new ListingViewCountResponse(id, listing.ViewCount);
        }

        var updatedRows = await dbContext.Listings
            .Where(l => l.Id == id &&
                        !l.IsDeleted &&
                        l.Status != ListingStatus.Archived &&
                        l.Status != ListingStatus.Cancelled)
            .ExecuteUpdateAsync(
                setters => setters.SetProperty(l => l.ViewCount, l => l.ViewCount + 1),
                cancellationToken);

        if (updatedRows == 0)
        {
            throw new NotFoundException("Listing not found.");
        }

        memoryCache.Set(
            cacheKey,
            true,
            new MemoryCacheEntryOptions
            {
                AbsoluteExpirationRelativeToNow = ViewDedupWindow,
                Size = 1
            });

        var viewCount = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == id)
            .Select(l => l.ViewCount)
            .FirstAsync(cancellationToken);

        return new ListingViewCountResponse(id, viewCount);
    }

    public async Task<ListingDetailDto> CreateAsync(
        CreateListingRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        ListingValidator.ValidateListingPayload(
            request.Title,
            request.Description,
            request.Category,
            request.Type,
            request.Condition,
            request.Price,
            request.Currency,
            request.IsFree,
            request.RentalPeriod,
            request.DurationText,
            request.DurationDays,
            request.Location);

        var listing = new Listing
        {
            OwnerId = currentUserId,
            Title = request.Title.Trim(),
            Description = request.Description.Trim(),
            Category = request.Category,
            Type = request.Type,
            Status = ListingStatus.Active,
            Condition = request.Condition,
            Price = request.Price,
            Currency = string.IsNullOrWhiteSpace(request.Currency)
                ? "TRY"
                : request.Currency.Trim().ToUpperInvariant(),
            IsFree = request.IsFree,
            RentalPeriod = request.RentalPeriod,
            DurationText = string.IsNullOrWhiteSpace(request.DurationText) ? null : request.DurationText.Trim(),
            DurationDays = request.DurationDays,
            Location = request.Location.Trim(),
            ViewCount = 0,
            IsDeleted = false
        };

        dbContext.Listings.Add(listing);

        if (listing.Type == ListingType.BorrowNeed)
        {
            var ownerName = await dbContext.Users
                .AsNoTracking()
                .Where(u => u.Id == currentUserId)
                .Select(u => u.FullName)
                .FirstOrDefaultAsync(cancellationToken);

            var borrowNeedText = NotificationTemplates.BorrowNeedCreated(ownerName);
            await notificationDispatcher.StageFanoutAsync(
                NotificationType.BorrowNeedCreated,
                currentUserId,
                borrowNeedText.Title,
                borrowNeedText.Body,
                "BorrowNeed",
                listing.Id,
                $"borrow-need:{listing.Id:N}",
                cancellationToken);
        }
        else
        {
            var newListingText = NotificationTemplates.NewListing();
            await notificationDispatcher.StageFanoutAsync(
                NotificationType.NewListing,
                currentUserId,
                newListingText.Title,
                newListingText.Body,
                "Listing",
                listing.Id,
                $"new-listing:{listing.Id:N}",
                cancellationToken);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await notificationDispatcher.PublishStagedAsync(cancellationToken);

        return await GetByIdAsync(listing.Id, cancellationToken);
    }

    public async Task<ListingDetailDto> UpdateAsync(
        Guid id,
        UpdateListingRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        ListingValidator.ValidateListingPayload(
            request.Title,
            request.Description,
            request.Category,
            request.Type,
            request.Condition,
            request.Price,
            request.Currency,
            request.IsFree,
            request.RentalPeriod,
            request.DurationText,
            request.DurationDays,
            request.Location);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockListingRowAsync(id, cancellationToken);

        var listing = await dbContext.Listings
            .FirstOrDefaultAsync(l => l.Id == id && !l.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can update this listing.");
        }

        if (listing.Type != request.Type)
        {
            var hasActiveOrPendingBorrowActivity =
                await HasActiveTransactionAsync(listing.Id, cancellationToken) ||
                await dbContext.BorrowRequests.AnyAsync(
                    br => br.ListingId == listing.Id && br.Status == BorrowRequestStatus.Pending,
                    cancellationToken);

            if (hasActiveOrPendingBorrowActivity)
            {
                throw new ConflictException(
                    "Listing type cannot be changed while pending borrow requests or an active borrow transaction exist.");
            }
        }

        listing.Title = request.Title.Trim();
        listing.Description = request.Description.Trim();
        listing.Category = request.Category;
        listing.Type = request.Type;
        listing.Condition = request.Condition;
        listing.Price = request.Price;
        listing.Currency = string.IsNullOrWhiteSpace(request.Currency)
            ? listing.Currency
            : request.Currency.Trim().ToUpperInvariant();
        listing.IsFree = request.IsFree;
        listing.RentalPeriod = request.RentalPeriod;
        listing.DurationText = string.IsNullOrWhiteSpace(request.DurationText) ? null : request.DurationText.Trim();
        listing.DurationDays = request.DurationDays;
        listing.Location = request.Location.Trim();

        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        await notificationDispatcher.PublishStagedAsync(cancellationToken);

        return await GetByIdAsync(listing.Id, cancellationToken);
    }

    public async Task<ListingDetailDto> UpdateStatusAsync(
        Guid id,
        UpdateListingStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (!Enum.IsDefined(request.Status))
        {
            throw new ValidationException("status", "Invalid listing status.");
        }

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockListingRowAsync(id, cancellationToken);

        var listing = await dbContext.Listings
            .FirstOrDefaultAsync(l => l.Id == id && !l.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can change this listing's status.");
        }

        if (listing.Status == request.Status)
        {
            return await GetByIdAsync(listing.Id, cancellationToken);
        }

        if (await HasActiveTransactionAsync(listing.Id, cancellationToken))
        {
            throw new ConflictException(
                "Listing status cannot be manually changed while an active borrow transaction exists.");
        }

        if (!IsValidManualStatusTransition(listing.Type, listing.Status, request.Status))
        {
            throw new ConflictException(
                $"Status transition from '{listing.Status}' to '{request.Status}' is not allowed for '{listing.Type}' listings.");
        }

        listing.Status = request.Status;

        if (request.Status is ListingStatus.Archived or ListingStatus.Cancelled or ListingStatus.Completed)
        {
            await RejectPendingRequestsForListingAsync(
                listing,
                currentUserId,
                InactiveListingRejectionNote,
                DateTime.UtcNow,
                cancellationToken);
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        await notificationDispatcher.PublishStagedAsync(cancellationToken);

        return await GetByIdAsync(listing.Id, cancellationToken);
    }

    public async Task SoftDeleteAsync(
        Guid id,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        await using var tx = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await LockListingRowAsync(id, cancellationToken);

        var listing = await dbContext.Listings
            .FirstOrDefaultAsync(l => l.Id == id && !l.IsDeleted, cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can delete this listing.");
        }

        if (await HasActiveTransactionAsync(listing.Id, cancellationToken))
        {
            throw new ConflictException(
                "Cannot delete a listing while an active borrow or rental transaction is in progress.");
        }

        var utcNow = DateTime.UtcNow;

        await RejectPendingRequestsForListingAsync(
            listing,
            currentUserId,
            DeletedListingRejectionNote,
            utcNow,
            cancellationToken);

        listing.IsDeleted = true;
        listing.DeletedAtUtc = utcNow;
        listing.Status = ListingStatus.Archived;

        await dbContext.SaveChangesAsync(cancellationToken);
        await tx.CommitAsync(cancellationToken);
        await notificationDispatcher.PublishStagedAsync(cancellationToken);
    }

    private Task LockListingRowAsync(Guid listingId, CancellationToken cancellationToken) =>
        dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM listings WHERE id = {listingId} FOR UPDATE",
            cancellationToken);

    private async Task RejectPendingRequestsForListingAsync(
        Listing listing,
        Guid actorUserId,
        string responseNote,
        DateTime utcNow,
        CancellationToken cancellationToken)
    {
        var pendingRequests = await dbContext.BorrowRequests
            .Where(br => br.ListingId == listing.Id && br.Status == BorrowRequestStatus.Pending)
            .ToListAsync(cancellationToken);

        foreach (var pending in pendingRequests)
        {
            pending.Status = BorrowRequestStatus.Rejected;
            pending.ResponseNote = responseNote;
            pending.RespondedAtUtc = utcNow;

            var notifText = NotificationTemplates.BorrowRequestRejectedListingClosed(listing.Title);
            await notificationDispatcher.StageAsync(
                new Notification
                {
                    UserId = pending.InitiatedByUserId,
                    ActorUserId = actorUserId,
                    Type = NotificationType.BorrowRequestRejected,
                    Title = notifText.Title,
                    Body = notifText.Body,
                    ReferenceType = "BorrowRequest",
                    ReferenceId = pending.Id,
                    DeduplicationKey = $"borrow-req-rejected:{pending.Id:N}"
                },
                cancellationToken);
        }
    }

    private Task<bool> HasActiveTransactionAsync(Guid listingId, CancellationToken cancellationToken) =>
        dbContext.BorrowTransactions
            .AsNoTracking()
            .AnyAsync(
                bt => bt.ListingId == listingId &&
                      bt.Status != BorrowTransactionStatus.Returned &&
                      bt.Status != BorrowTransactionStatus.Cancelled,
                cancellationToken);

    private static bool IsValidManualStatusTransition(
        ListingType type,
        ListingStatus current,
        ListingStatus target)
    {
        return type switch
        {
            ListingType.Sale => (current, target) switch
            {
                (ListingStatus.Active, ListingStatus.Reserved) => true,
                (ListingStatus.Active, ListingStatus.Completed) => true,
                (ListingStatus.Active, ListingStatus.Cancelled) => true,
                (ListingStatus.Active, ListingStatus.Archived) => true,
                (ListingStatus.Reserved, ListingStatus.Active) => true,
                (ListingStatus.Reserved, ListingStatus.Completed) => true,
                (ListingStatus.Reserved, ListingStatus.Cancelled) => true,
                (ListingStatus.Archived, ListingStatus.Active) => true,
                _ => false
            },
            ListingType.Rent => (current, target) switch
            {
                (ListingStatus.Active, ListingStatus.Archived) => true,
                (ListingStatus.Active, ListingStatus.Cancelled) => true,
                (ListingStatus.Archived, ListingStatus.Active) => true,
                _ => false
            },
            ListingType.BorrowNeed => (current, target) switch
            {
                (ListingStatus.Active, ListingStatus.Cancelled) => true,
                (ListingStatus.Active, ListingStatus.Archived) => true,
                (ListingStatus.Active, ListingStatus.Completed) => true,
                (ListingStatus.Archived, ListingStatus.Active) => true,
                _ => false
            },
            _ => false
        };
    }

    private static string EscapeLike(string input) =>
        input.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
