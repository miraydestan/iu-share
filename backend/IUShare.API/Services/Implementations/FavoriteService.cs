using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Favorites;
using IUShare.API.DTOs.Listings;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class FavoriteService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    INotificationDispatcher notificationDispatcher) : IFavoriteService
{
    public async Task<PagedResponse<FavoriteItemDto>> GetCurrentUserFavoritesAsync(
        PaginationQuery pagination,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var (page, pageSize) = pagination.Normalize();

        var query = dbContext.Favorites
            .AsNoTracking()
            .Where(f => f.UserId == currentUserId && !f.Listing.IsDeleted);

        var totalCount = await query.CountAsync(cancellationToken);

        var items = await query
            .OrderByDescending(f => f.CreatedAtUtc)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(f => new FavoriteItemDto(
                f.Id,
                f.ListingId,
                f.CreatedAtUtc,
                new ListingSummaryDto(
                    f.Listing.Id,
                    f.Listing.OwnerId,
                    f.Listing.Title,
                    f.Listing.Category,
                    f.Listing.Type,
                    f.Listing.Status,
                    f.Listing.Condition,
                    f.Listing.Price,
                    f.Listing.Currency,
                    f.Listing.IsFree,
                    f.Listing.RentalPeriod,
                    f.Listing.DurationText,
                    f.Listing.DurationDays,
                    f.Listing.Location,
                    f.Listing.ViewCount,
                    f.Listing.Images
                        .OrderByDescending(i => i.IsPrimary)
                        .ThenBy(i => i.DisplayOrder)
                        .Select(i => i.ImageUrl)
                        .FirstOrDefault(),
                    new ListingOwnerDto(
                        f.Listing.Owner.Id,
                        f.Listing.Owner.FullName,
                        f.Listing.Owner.University,
                        f.Listing.Owner.Faculty,
                        f.Listing.Owner.AvatarUrl,
                        f.Listing.Owner.IsVerifiedStudent),
                    f.Listing.CreatedAtUtc,
                    f.Listing.UpdatedAtUtc)))
            .ToListAsync(cancellationToken);

        return PagedResponse<FavoriteItemDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<FavoriteItemDto> AddFavoriteAsync(
        Guid listingId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId, l.Title, l.Type, l.Status })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.Status is ListingStatus.Archived or ListingStatus.Cancelled)
        {
            throw new ConflictException("Cannot favorite an archived or cancelled listing.");
        }

        var alreadyFavorited = await dbContext.Favorites
            .AsNoTracking()
            .AnyAsync(f => f.UserId == currentUserId && f.ListingId == listingId, cancellationToken);

        if (alreadyFavorited)
        {
            throw new ConflictException("Listing is already in your favorites.");
        }

        var favorite = new Favorite
        {
            UserId = currentUserId,
            ListingId = listingId
        };

        dbContext.Favorites.Add(favorite);

        if (listing.OwnerId != currentUserId)
        {
            var notifText = NotificationTemplates.ListingFavorited(listing.Title);

            await notificationDispatcher.StageAsync(
                new Notification
                {
                    UserId = listing.OwnerId,
                    ActorUserId = currentUserId,
                    Type = NotificationType.ListingFavorited,
                    Title = notifText.Title,
                    Body = notifText.Body,
                    ReferenceType = listing.Type == ListingType.BorrowNeed ? "BorrowNeed" : "Listing",
                    ReferenceId = listing.Id,
                    DeduplicationKey = $"listing-fav:{favorite.Id:N}"
                },
                cancellationToken);
        }

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            throw new ConflictException("Listing is already in your favorites.");
        }

        await notificationDispatcher.PublishStagedAsync(cancellationToken);

        return await dbContext.Favorites
            .AsNoTracking()
            .Where(f => f.Id == favorite.Id)
            .Select(f => new FavoriteItemDto(
                f.Id,
                f.ListingId,
                f.CreatedAtUtc,
                new ListingSummaryDto(
                    f.Listing.Id,
                    f.Listing.OwnerId,
                    f.Listing.Title,
                    f.Listing.Category,
                    f.Listing.Type,
                    f.Listing.Status,
                    f.Listing.Condition,
                    f.Listing.Price,
                    f.Listing.Currency,
                    f.Listing.IsFree,
                    f.Listing.RentalPeriod,
                    f.Listing.DurationText,
                    f.Listing.DurationDays,
                    f.Listing.Location,
                    f.Listing.ViewCount,
                    f.Listing.Images
                        .OrderByDescending(i => i.IsPrimary)
                        .ThenBy(i => i.DisplayOrder)
                        .Select(i => i.ImageUrl)
                        .FirstOrDefault(),
                    new ListingOwnerDto(
                        f.Listing.Owner.Id,
                        f.Listing.Owner.FullName,
                        f.Listing.Owner.University,
                        f.Listing.Owner.Faculty,
                        f.Listing.Owner.AvatarUrl,
                        f.Listing.Owner.IsVerifiedStudent),
                    f.Listing.CreatedAtUtc,
                    f.Listing.UpdatedAtUtc)))
            .FirstAsync(cancellationToken);
    }

    public async Task RemoveFavoriteAsync(
        Guid listingId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var favorite = await dbContext.Favorites
            .FirstOrDefaultAsync(f => f.UserId == currentUserId && f.ListingId == listingId, cancellationToken)
            ?? throw new NotFoundException("Favorite not found.");

        dbContext.Favorites.Remove(favorite);
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<FavoriteStatusDto> GetFavoriteStatusAsync(
        Guid listingId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var isFavorite = await dbContext.Favorites
            .AsNoTracking()
            .AnyAsync(
                f => f.UserId == currentUserId &&
                     f.ListingId == listingId &&
                     !f.Listing.IsDeleted,
                cancellationToken);

        return new FavoriteStatusDto(listingId, isFavorite);
    }
}
