using IUShare.API.Data;
using IUShare.API.DTOs.Listings;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed class ListingImageService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IFileStorageService fileStorage,
    IOptions<StorageOptions> storageOptions) : IListingImageService
{
    public async Task<IReadOnlyList<ListingImageDto>> GetImagesAsync(
        Guid listingId,
        CancellationToken cancellationToken = default)
    {
        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId, l.Status })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.Status is Models.Enums.ListingStatus.Archived or Models.Enums.ListingStatus.Cancelled)
        {
            var currentUserId = await currentUserContext.GetOptionalUserIdAsync(cancellationToken);
            if (currentUserId != listing.OwnerId)
            {
                throw new NotFoundException("Listing not found.");
            }
        }

        return await dbContext.ListingImages
            .AsNoTracking()
            .Where(li => li.ListingId == listingId)
            .OrderByDescending(li => li.IsPrimary)
            .ThenBy(li => li.DisplayOrder)
            .ThenBy(li => li.CreatedAtUtc)
            .Select(li => MapToDto(li))
            .ToListAsync(cancellationToken);
    }

    public async Task<ListingImageDto> AddImageAsync(
        Guid listingId,
        AddListingImageRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        ListingValidator.ValidateAddImageRequest(request);

        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can add images to this listing.");
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        await dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM listings WHERE id = {listingId} FOR UPDATE",
            cancellationToken);

        var currentImageCount = await dbContext.ListingImages
            .AsNoTracking()
            .CountAsync(li => li.ListingId == listingId, cancellationToken);

        if (currentImageCount >= storageOptions.Value.MaxImagesPerListing)
        {
            throw new ValidationException(
                "imageUrl",
                $"A listing can have at most {storageOptions.Value.MaxImagesPerListing} images.");
        }

        var existingPrimary = await dbContext.ListingImages
            .FirstOrDefaultAsync(li => li.ListingId == listingId && li.IsPrimary, cancellationToken);

        var shouldBePrimary = request.IsPrimary || existingPrimary is null;

        if (shouldBePrimary && existingPrimary is not null)
        {
            existingPrimary.IsPrimary = false;
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        var image = new ListingImage
        {
            ListingId = listingId,
            ImageUrl = request.ImageUrl.Trim(),
            // Never accept client-supplied StorageKey values; local storage keys are server-managed exclusively.
            StorageKey = null,
            ContentType = string.IsNullOrWhiteSpace(request.ContentType) ? null : request.ContentType.Trim().ToLowerInvariant(),
            FileSizeBytes = request.FileSizeBytes,
            DisplayOrder = request.DisplayOrder,
            IsPrimary = shouldBePrimary
        };

        dbContext.ListingImages.Add(image);
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return MapToDto(image);
    }

    public async Task<ListingImageDto> UploadImageAsync(
        Guid listingId,
        IFormFile file,
        bool isPrimary = false,
        int? displayOrder = null,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var storageCfg = storageOptions.Value;

        if (displayOrder is < 0)
        {
            throw new ValidationException("displayOrder", "DisplayOrder cannot be negative.");
        }

        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can upload images for this listing.");
        }

        var currentImageCount = await dbContext.ListingImages
            .AsNoTracking()
            .CountAsync(li => li.ListingId == listingId, cancellationToken);

        if (currentImageCount >= storageCfg.MaxImagesPerListing)
        {
            throw new ValidationException(
                "file",
                $"A listing can have at most {storageCfg.MaxImagesPerListing} images.");
        }

        var validated = await MediaFileValidator.ValidateImageAsync(
            file,
            storageCfg.MaxListingImageBytes,
            "file",
            cancellationToken);

        StoredFileResult stored;
        await using (var rawStream = file.OpenReadStream())
        await using (var sanitizedStream = await ImageMetadataSanitizer.StripMetadataAsync(
            rawStream,
            validated.CanonicalContentType,
            "file",
            cancellationToken))
        {
            stored = await fileStorage.SaveAsync(
                MediaStoragePaths.BuildListingCategoryDirectory(listingId),
                sanitizedStream,
                validated.CanonicalExtension,
                cancellationToken);
        }

        try
        {
            await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

            await dbContext.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM listings WHERE id = {listingId} FOR UPDATE",
                cancellationToken);

            var lockedImageCount = await dbContext.ListingImages
                .AsNoTracking()
                .CountAsync(li => li.ListingId == listingId, cancellationToken);

            if (lockedImageCount >= storageCfg.MaxImagesPerListing)
            {
                throw new ValidationException(
                    "file",
                    $"A listing can have at most {storageCfg.MaxImagesPerListing} images.");
            }

            var existingPrimary = await dbContext.ListingImages
                .FirstOrDefaultAsync(li => li.ListingId == listingId && li.IsPrimary, cancellationToken);

            var shouldBePrimary = isPrimary || existingPrimary is null;

            if (shouldBePrimary && existingPrimary is not null)
            {
                existingPrimary.IsPrimary = false;
                await dbContext.SaveChangesAsync(cancellationToken);
            }

            var resolvedOrder = displayOrder ?? lockedImageCount;
            var imageId = Guid.CreateVersion7();

            var image = new ListingImage
            {
                Id = imageId,
                ListingId = listingId,
                ImageUrl = $"/api/media/listings/{imageId}",
                StorageKey = stored.StorageKey,
                ContentType = validated.CanonicalContentType,
                FileSizeBytes = stored.SizeBytes,
                DisplayOrder = resolvedOrder,
                IsPrimary = shouldBePrimary
            };

            dbContext.ListingImages.Add(image);
            await dbContext.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return MapToDto(image);
        }
        catch
        {
            await fileStorage.DeleteAsync(stored.StorageKey, CancellationToken.None);
            throw;
        }
    }

    public async Task<ListingImageDto> UpdateDisplayOrderAsync(
        Guid listingId,
        Guid imageId,
        UpdateListingImageOrderRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (request.DisplayOrder < 0)
        {
            throw new ValidationException("displayOrder", "DisplayOrder cannot be negative.");
        }

        var image = await LoadOwnedImageAsync(listingId, imageId, currentUserId, cancellationToken);

        image.DisplayOrder = request.DisplayOrder;
        await dbContext.SaveChangesAsync(cancellationToken);

        return MapToDto(image);
    }

    public async Task<ListingImageDto> SetPrimaryImageAsync(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var image = await LoadOwnedImageAsync(listingId, imageId, currentUserId, cancellationToken);

        if (image.IsPrimary)
        {
            return MapToDto(image);
        }

        await using var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken);

        var currentPrimary = await dbContext.ListingImages
            .FirstOrDefaultAsync(li => li.ListingId == listingId && li.IsPrimary, cancellationToken);

        if (currentPrimary is not null && currentPrimary.Id != image.Id)
        {
            currentPrimary.IsPrimary = false;
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        image.IsPrimary = true;
        await dbContext.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return MapToDto(image);
    }

    public async Task RemoveImageAsync(
        Guid listingId,
        Guid imageId,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        var image = await LoadOwnedImageAsync(listingId, imageId, currentUserId, cancellationToken);
        var wasPrimary = image.IsPrimary;
        var storageKeyToDelete = image.StorageKey;

        await using (var transaction = await dbContext.Database.BeginTransactionAsync(cancellationToken))
        {
            dbContext.ListingImages.Remove(image);
            await dbContext.SaveChangesAsync(cancellationToken);

            if (wasPrimary)
            {
                var nextPrimary = await dbContext.ListingImages
                    .Where(li => li.ListingId == listingId)
                    .OrderBy(li => li.DisplayOrder)
                    .ThenBy(li => li.CreatedAtUtc)
                    .FirstOrDefaultAsync(cancellationToken);

                if (nextPrimary is not null)
                {
                    nextPrimary.IsPrimary = true;
                    await dbContext.SaveChangesAsync(cancellationToken);
                }
            }

            await transaction.CommitAsync(cancellationToken);
        }

        if (MediaStoragePaths.IsValidListingStorageKey(listingId, storageKeyToDelete))
        {
            await fileStorage.DeleteAsync(storageKeyToDelete!, CancellationToken.None);
        }
    }

    private async Task<ListingImage> LoadOwnedImageAsync(
        Guid listingId,
        Guid imageId,
        Guid currentUserId,
        CancellationToken cancellationToken)
    {
        var listing = await dbContext.Listings
            .AsNoTracking()
            .Where(l => l.Id == listingId && !l.IsDeleted)
            .Select(l => new { l.Id, l.OwnerId })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Listing not found.");

        if (listing.OwnerId != currentUserId)
        {
            throw new ForbiddenException("Only the listing owner can manage images for this listing.");
        }

        return await dbContext.ListingImages
            .FirstOrDefaultAsync(li => li.Id == imageId && li.ListingId == listingId, cancellationToken)
            ?? throw new NotFoundException("Listing image not found.");
    }

    private static ListingImageDto MapToDto(ListingImage li) =>
        new(
            li.Id,
            li.ListingId,
            li.ImageUrl,
            li.ContentType,
            li.FileSizeBytes,
            li.DisplayOrder,
            li.IsPrimary,
            li.CreatedAtUtc);
}
