using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Listings;
using IUShare.API.DTOs.Users;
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

public sealed class UserService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IFileStorageService fileStorage,
    IOptions<StorageOptions> storageOptions,
    TimeProvider? timeProvider = null,
    MediaDeletionProcessor? mediaDeletionProcessor = null) : IUserService
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;
    public async Task<UserProfileDto> GetCurrentProfileAsync(CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var user = await dbContext.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken)
            ?? throw new NotFoundException("User profile not found.");

        return MapToProfileDto(user);
    }

    public async Task<UserProfileDto> UpdateCurrentProfileAsync(
        UpdateUserProfileRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        ValidateUpdateProfileRequest(request, currentUserId);

        var user = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken)
            ?? throw new NotFoundException("User profile not found.");

        var previousAvatarUrl = user.AvatarUrl;
        var nextAvatarUrl = NormalizeOptional(request.AvatarUrl);

        user.FullName = request.FullName.Trim();
        user.Faculty = NormalizeOptional(request.Faculty);
        user.Department = NormalizeOptional(request.Department);
        user.Grade = NormalizeOptional(request.Grade);
        user.AvatarUrl = nextAvatarUrl;

        await dbContext.SaveChangesAsync(cancellationToken);

        if (!string.Equals(previousAvatarUrl, nextAvatarUrl, StringComparison.Ordinal) &&
            MediaStoragePaths.TryExtractAvatarStorageKeyForUser(currentUserId, previousAvatarUrl, out var oldStorageKey))
        {
            await DeleteAvatarFileIfUnreferencedAsync(currentUserId, previousAvatarUrl!, oldStorageKey);
        }

        return MapToProfileDto(user);
    }

    public async Task<UserProfileDto> UploadCurrentUserAvatarAsync(
        IFormFile file,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var maxBytes = storageOptions.Value.MaxListingImageBytes;

        var validated = await MediaFileValidator.ValidateImageAsync(
            file,
            maxBytes,
            "file",
            cancellationToken);

        var user = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken)
            ?? throw new NotFoundException("User profile not found.");

        var previousAvatarUrl = user.AvatarUrl;

        StoredFileResult stored;
        await using (var rawStream = file.OpenReadStream())
        await using (var sanitizedStream = await ImageMetadataSanitizer.StripMetadataAsync(
            rawStream,
            validated.CanonicalContentType,
            "file",
            cancellationToken))
        {
            stored = await fileStorage.SaveAsync(
                MediaStoragePaths.BuildAvatarCategoryDirectory(currentUserId),
                sanitizedStream,
                validated.CanonicalExtension,
                cancellationToken);
        }

        var storedFileName = Path.GetFileName(stored.StorageKey);
        var newAvatarUrl = MediaStoragePaths.BuildAvatarPublicUrl(currentUserId, storedFileName);

        try
        {
            user.AvatarUrl = newAvatarUrl;
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            await fileStorage.DeleteAsync(stored.StorageKey, CancellationToken.None);
            throw;
        }

        if (MediaStoragePaths.TryExtractAvatarStorageKeyForUser(currentUserId, previousAvatarUrl, out var previousStorageKey) &&
            !string.Equals(previousStorageKey, stored.StorageKey, StringComparison.Ordinal))
        {
            await DeleteAvatarFileIfUnreferencedAsync(currentUserId, previousAvatarUrl!, previousStorageKey);
        }

        return MapToProfileDto(user);
    }

    public async Task<UserProfileDto> DeleteCurrentUserAvatarAsync(
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var user = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken)
            ?? throw new NotFoundException("User profile not found.");

        var previousAvatarUrl = user.AvatarUrl;
        if (string.IsNullOrWhiteSpace(previousAvatarUrl))
        {
            return MapToProfileDto(user);
        }

        user.AvatarUrl = null;
        await dbContext.SaveChangesAsync(cancellationToken);

        if (MediaStoragePaths.TryExtractAvatarStorageKeyForUser(currentUserId, previousAvatarUrl, out var previousStorageKey))
        {
            await DeleteAvatarFileIfUnreferencedAsync(currentUserId, previousAvatarUrl, previousStorageKey);
        }

        return MapToProfileDto(user);
    }

    public async Task DeleteCurrentAccountAsync(CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var utcNow = _timeProvider.GetUtcNow().UtcDateTime;
        var storageKeysToDelete = new HashSet<string>(StringComparer.Ordinal);

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        // Acquire the users row lock first (matching MessagingService's users -> conversations lock order)
        // so concurrent account deletion and message sends serialize cleanly without deadlocking.
        var user = dbContext.Database.IsNpgsql()
            ? await dbContext.Users
                .FromSqlInterpolated($"SELECT * FROM users WHERE id = {currentUserId} FOR UPDATE")
                .FirstOrDefaultAsync(cancellationToken)
            : await dbContext.Users
                .FirstOrDefaultAsync(u => u.Id == currentUserId, cancellationToken);

        if (user is null || !user.IsActive || user.DeletedAtUtc is not null)
        {
            throw new UnauthorizedException("User account is inactive or already deleted.");
        }

        if (MediaStoragePaths.TryExtractAvatarStorageKeyForUser(currentUserId, user.AvatarUrl, out var avatarKey))
        {
            storageKeysToDelete.Add(avatarKey);
        }

        var ownedListingIds = await dbContext.Listings
            .Where(l => l.OwnerId == currentUserId)
            .Select(l => l.Id)
            .ToListAsync(cancellationToken);

        if (ownedListingIds.Count > 0)
        {
            var listingImages = await dbContext.ListingImages
                .Where(li => ownedListingIds.Contains(li.ListingId))
                .ToListAsync(cancellationToken);

            foreach (var image in listingImages)
            {
                if (!string.IsNullOrWhiteSpace(image.StorageKey))
                {
                    storageKeysToDelete.Add(image.StorageKey);
                }
            }

            if (listingImages.Count > 0)
            {
                dbContext.ListingImages.RemoveRange(listingImages);
            }

            await dbContext.Favorites
                .Where(f => ownedListingIds.Contains(f.ListingId))
                .ExecuteDeleteAsync(cancellationToken);

            await dbContext.Listings
                .Where(l => l.OwnerId == currentUserId)
                .ExecuteUpdateAsync(
                    s => s
                        .SetProperty(l => l.Status, ListingStatus.Archived)
                        .SetProperty(l => l.IsDeleted, true)
                        .SetProperty(l => l.DeletedAtUtc, utcNow)
                        .SetProperty(l => l.UpdatedAtUtc, utcNow),
                    cancellationToken);
        }

        await dbContext.Favorites
            .Where(f => f.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.BorrowRequests
            .Where(br =>
                (br.BorrowerId == currentUserId || br.LenderId == currentUserId) &&
                br.Status == BorrowRequestStatus.Pending)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(br => br.Status, BorrowRequestStatus.Cancelled)
                    .SetProperty(br => br.RespondedAtUtc, utcNow)
                    .SetProperty(br => br.ResponseNote, "Kullanıcı hesabı silindiği için talep iptal edildi.")
                    .SetProperty(br => br.UpdatedAtUtc, utcNow),
                cancellationToken);

        // Hide conversations only on the deleted user's side so the other participant keeps their chat history.
        await dbContext.Conversations
            .Where(c => c.ListingOwnerId == currentUserId && c.OwnerDeletedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(c => c.OwnerDeletedAtUtc, utcNow)
                    .SetProperty(c => c.UpdatedAtUtc, utcNow),
                cancellationToken);

        await dbContext.Conversations
            .Where(c => c.ParticipantUserId == currentUserId && c.ParticipantDeletedAtUtc == null)
            .ExecuteUpdateAsync(
                s => s
                    .SetProperty(c => c.ParticipantDeletedAtUtc, utcNow)
                    .SetProperty(c => c.UpdatedAtUtc, utcNow),
                cancellationToken);

        await dbContext.UserPushTokens
            .Where(t => t.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.UserNotificationPreferences
            .Where(p => p.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.PushOutbox
            .Where(m => m.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.Notifications
            .Where(n => n.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.Notifications
            .Where(n => n.ActorUserId == currentUserId)
            .ExecuteUpdateAsync(
                s => s.SetProperty(n => n.ActorUserId, (Guid?)null),
                cancellationToken);

        await dbContext.RefreshTokens
            .Where(rt => rt.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.EmailVerificationTokens
            .Where(t => t.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.PasswordResetTokens
            .Where(t => t.UserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        await dbContext.UserBlocks
            .Where(b => b.BlockerUserId == currentUserId || b.BlockedUserId == currentUserId)
            .ExecuteDeleteAsync(cancellationToken);

        user.Email = $"deleted-{currentUserId:N}@deleted.vefalas.local";
        user.FullName = "Silinmiş Kullanıcı";
        user.BirthDate = null;
        user.PasswordHash = null;
        user.Faculty = null;
        user.Department = null;
        user.Grade = null;
        user.AvatarUrl = null;
        user.IsActive = false;
        user.IsEmailVerified = false;
        user.EmailVerifiedAtUtc = null;
        user.IsVerifiedStudent = false;
        user.FailedLoginCount = 0;
        user.LockoutEndUtc = null;
        user.TokenVersion += 1;
        user.DeletedAtUtc = utcNow;

        var queuedMediaDeletionIds = new List<Guid>(storageKeysToDelete.Count);
        if (storageKeysToDelete.Count > 0)
        {
            var alreadyPendingKeys = await dbContext.MediaDeletionOutbox
                .AsNoTracking()
                .Where(m => m.Status == MediaDeletionStatus.Pending && storageKeysToDelete.Contains(m.StorageKey))
                .Select(m => m.StorageKey)
                .ToListAsync(cancellationToken);

            var pendingSet = alreadyPendingKeys.ToHashSet(StringComparer.Ordinal);
            foreach (var storageKey in storageKeysToDelete)
            {
                if (pendingSet.Contains(storageKey))
                {
                    continue;
                }

                var item = new MediaDeletionOutboxItem
                {
                    Id = Guid.CreateVersion7(),
                    StorageKey = storageKey,
                    Status = MediaDeletionStatus.Pending,
                    AttemptCount = 0,
                    MaxAttempts = 6,
                    NextAttemptAtUtc = utcNow
                };
                dbContext.MediaDeletionOutbox.Add(item);
                queuedMediaDeletionIds.Add(item.Id);
            }
        }

        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        if (queuedMediaDeletionIds.Count > 0)
        {
            if (mediaDeletionProcessor is not null)
            {
                try
                {
                    await mediaDeletionProcessor.TryProcessItemsAsync(queuedMediaDeletionIds, CancellationToken.None);
                }
                catch
                {
                    // Outbox items remain Pending in PostgreSQL and will be retried by NotificationDeliveryWorker.
                }
            }
            else
            {
                foreach (var storageKey in storageKeysToDelete)
                {
                    try
                    {
                        await fileStorage.DeleteAsync(storageKey, CancellationToken.None);
                    }
                    catch
                    {
                        // Best-effort fallback when processor is not provided.
                    }
                }
            }
        }
    }

    private async Task DeleteAvatarFileIfUnreferencedAsync(
        Guid ownerUserId,
        string previousAvatarUrl,
        string storageKey)
    {
        var stillReferencedElsewhere = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(
                u => u.Id != ownerUserId && u.AvatarUrl == previousAvatarUrl,
                CancellationToken.None);

        if (!stillReferencedElsewhere)
        {
            await fileStorage.DeleteAsync(storageKey, CancellationToken.None);
        }
    }

    public async Task<PublicUserProfileDto> GetPublicProfileAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var user = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == userId && u.IsActive)
            .Select(u => new PublicUserProfileDto(
                u.Id,
                u.FullName,
                u.University,
                u.Faculty,
                u.Department,
                u.Grade,
                u.AvatarUrl,
                u.IsVerifiedStudent,
                u.CreatedAtUtc))
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("User not found.");

        return user;
    }

    public async Task<PagedResponse<ListingSummaryDto>> GetUserListingsAsync(
        Guid userId,
        PaginationQuery pagination,
        CancellationToken cancellationToken = default)
    {
        var userExists = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.IsActive, cancellationToken);

        if (!userExists)
        {
            throw new NotFoundException("User not found.");
        }

        var (page, pageSize) = pagination.Normalize();

        var baseQuery = dbContext.Listings
            .AsNoTracking()
            .Where(l => l.OwnerId == userId && !l.IsDeleted && l.Status == ListingStatus.Active);

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var items = await baseQuery
            .OrderByDescending(l => l.CreatedAtUtc)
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

    private static void ValidateUpdateProfileRequest(UpdateUserProfileRequest request, Guid currentUserId)
    {
        var errors = new Dictionary<string, List<string>>();

        if (string.IsNullOrWhiteSpace(request.FullName))
        {
            errors["fullName"] = ["FullName is required."];
        }
        else if (request.FullName.Trim().Length > 120)
        {
            errors["fullName"] = ["FullName must not exceed 120 characters."];
        }

        if (!string.IsNullOrWhiteSpace(request.Faculty) && request.Faculty.Trim().Length > 150)
        {
            errors["faculty"] = ["Faculty must not exceed 150 characters."];
        }

        if (!string.IsNullOrWhiteSpace(request.Department) && request.Department.Trim().Length > 150)
        {
            errors["department"] = ["Department must not exceed 150 characters."];
        }

        if (!string.IsNullOrWhiteSpace(request.Grade) && request.Grade.Trim().Length > 50)
        {
            errors["grade"] = ["Grade must not exceed 50 characters."];
        }

        if (!string.IsNullOrWhiteSpace(request.AvatarUrl))
        {
            var trimmed = request.AvatarUrl.Trim();
            if (trimmed.Length > 500)
            {
                errors["avatarUrl"] = ["AvatarUrl must not exceed 500 characters."];
            }
            else
            {
                var isOwnManagedAvatar = MediaStoragePaths.TryExtractAvatarStorageKeyForUser(
                    currentUserId,
                    trimmed,
                    out _);
                var isAbsoluteHttpUrl =
                    Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) &&
                    (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

                if (!isOwnManagedAvatar && !isAbsoluteHttpUrl)
                {
                    errors["avatarUrl"] = ["AvatarUrl must be a valid HTTP or HTTPS URL."];
                }
            }
        }

        if (errors.Count > 0)
        {
            throw new ValidationException(errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value.ToArray()));
        }
    }

    private static string? NormalizeOptional(string? value) =>
        string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static UserProfileDto MapToProfileDto(User user) =>
        new(
            user.Id,
            user.Email,
            user.FullName,
            user.University,
            user.Faculty,
            user.Department,
            user.Grade,
            user.AvatarUrl,
            user.Role,
            user.IsEmailVerified,
            user.IsVerifiedStudent,
            user.CreatedAtUtc,
            user.UpdatedAtUtc);

    public async Task<IReadOnlyList<BlockedUserDto>> GetBlockedUsersAsync(
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        return await dbContext.UserBlocks
            .AsNoTracking()
            .Where(b => b.BlockerUserId == currentUserId &&
                        b.BlockedUser.IsActive &&
                        b.BlockedUser.DeletedAtUtc == null)
            .OrderByDescending(b => b.CreatedAtUtc)
            .Select(b => new BlockedUserDto(
                b.BlockedUserId,
                b.BlockedUser.FullName,
                b.BlockedUser.Faculty,
                b.BlockedUser.AvatarUrl,
                b.CreatedAtUtc))
            .ToListAsync(cancellationToken);
    }

    public async Task<BlockedUserDto> BlockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (targetUserId == Guid.Empty)
        {
            throw new ValidationException("userId", "Geçerli bir kullanıcı kimliği gereklidir.");
        }

        if (targetUserId == currentUserId)
        {
            throw new ValidationException("userId", "Kendinizi engelleyemezsiniz.");
        }

        var targetUser = await dbContext.Users
            .AsNoTracking()
            .Where(u => u.Id == targetUserId && u.IsActive && u.DeletedAtUtc == null)
            .Select(u => new
            {
                u.Id,
                u.FullName,
                u.Faculty,
                u.AvatarUrl
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("User not found.");

        var existingBlock = await dbContext.UserBlocks
            .AsNoTracking()
            .Where(b => b.BlockerUserId == currentUserId && b.BlockedUserId == targetUserId)
            .Select(b => new { b.CreatedAtUtc })
            .FirstOrDefaultAsync(cancellationToken);

        if (existingBlock is not null)
        {
            return new BlockedUserDto(
                targetUser.Id,
                targetUser.FullName,
                targetUser.Faculty,
                targetUser.AvatarUrl,
                existingBlock.CreatedAtUtc);
        }

        var utcNow = _timeProvider.GetUtcNow().UtcDateTime;
        var block = new UserBlock
        {
            Id = Guid.CreateVersion7(),
            BlockerUserId = currentUserId,
            BlockedUserId = targetUserId,
            CreatedAtUtc = utcNow
        };

        dbContext.UserBlocks.Add(block);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            dbContext.Entry(block).State = EntityState.Detached;
            var raced = await dbContext.UserBlocks
                .AsNoTracking()
                .Where(b => b.BlockerUserId == currentUserId && b.BlockedUserId == targetUserId)
                .Select(b => new { b.CreatedAtUtc })
                .FirstAsync(cancellationToken);

            return new BlockedUserDto(
                targetUser.Id,
                targetUser.FullName,
                targetUser.Faculty,
                targetUser.AvatarUrl,
                raced.CreatedAtUtc);
        }

        return new BlockedUserDto(
            targetUser.Id,
            targetUser.FullName,
            targetUser.Faculty,
            targetUser.AvatarUrl,
            utcNow);
    }

    public async Task UnblockUserAsync(
        Guid targetUserId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (targetUserId == Guid.Empty)
        {
            return;
        }

        await dbContext.UserBlocks
            .Where(b => b.BlockerUserId == currentUserId && b.BlockedUserId == targetUserId)
            .ExecuteDeleteAsync(cancellationToken);
    }
}
