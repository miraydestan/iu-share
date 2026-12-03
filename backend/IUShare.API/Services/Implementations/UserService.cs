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

namespace IUShare.API.Services.Implementations;

public sealed class UserService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IFileStorageService fileStorage,
    IOptions<StorageOptions> storageOptions) : IUserService
{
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
        await using (var stream = file.OpenReadStream())
        {
            stored = await fileStorage.SaveAsync(
                MediaStoragePaths.BuildAvatarCategoryDirectory(currentUserId),
                stream,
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
}
