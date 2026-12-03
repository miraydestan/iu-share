using IUShare.API.Data;
using IUShare.API.Exceptions;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using IUShare.API.Validators;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/media")]
public sealed class MediaController(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    IFileStorageService fileStorage) : ControllerBase
{
    /// <summary>
    /// Serves an uploaded listing image file. Active/Reserved/Completed listings are publicly readable;
    /// Archived and Cancelled listings are restricted to the listing owner with private no-store caching.
    /// </summary>
    [HttpGet("listings/{imageId:guid}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetListingImage(
        Guid imageId,
        CancellationToken cancellationToken)
    {
        var record = await dbContext.ListingImages
            .AsNoTracking()
            .Where(li => li.Id == imageId && !li.Listing.IsDeleted)
            .Select(li => new
            {
                li.ListingId,
                li.StorageKey,
                li.ContentType,
                li.Listing.OwnerId,
                li.Listing.Status
            })
            .FirstOrDefaultAsync(cancellationToken);

        if (record is null || !MediaStoragePaths.IsValidListingStorageKey(record.ListingId, record.StorageKey))
        {
            throw new NotFoundException("Listing image not found.");
        }

        var isRestrictedStatus = record.Status is ListingStatus.Archived or ListingStatus.Cancelled;
        if (isRestrictedStatus)
        {
            var currentUserId = await currentUserContext.GetOptionalUserIdAsync(cancellationToken);
            if (currentUserId != record.OwnerId)
            {
                throw new NotFoundException("Listing image not found.");
            }
        }

        var stream = await fileStorage.OpenReadAsync(record.StorageKey!, cancellationToken)
            ?? throw new NotFoundException("Listing image file not found.");

        Response.Headers.XContentTypeOptions = "nosniff";
        if (isRestrictedStatus)
        {
            Response.Headers.CacheControl = "private, no-store";
            Response.Headers.Vary = "Authorization";
        }
        else
        {
            Response.Headers.CacheControl = "public, max-age=86400";
        }

        return File(stream, record.ContentType ?? "application/octet-stream");
    }

    /// <summary>
    /// Serves a private message image attachment strictly to authenticated participants of the conversation.
    /// </summary>
    [HttpGet("attachments/{attachmentId:guid}")]
    [Authorize]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetMessageAttachment(
        Guid attachmentId,
        CancellationToken cancellationToken)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        var record = await dbContext.MessageAttachments
            .AsNoTracking()
            .Where(a => a.Id == attachmentId && !a.Message.IsDeleted)
            .Select(a => new
            {
                a.ConversationId,
                a.StorageKey,
                a.ContentType,
                a.Conversation.ListingOwnerId,
                a.Conversation.ParticipantUserId
            })
            .FirstOrDefaultAsync(cancellationToken)
            ?? throw new NotFoundException("Message attachment not found.");

        if (record.ListingOwnerId != currentUserId && record.ParticipantUserId != currentUserId)
        {
            throw new ForbiddenException("You do not have permission to access this attachment.");
        }

        if (!MediaStoragePaths.IsValidMessageAttachmentStorageKey(record.ConversationId, record.StorageKey))
        {
            throw new NotFoundException("Message attachment not found.");
        }

        var stream = await fileStorage.OpenReadAsync(record.StorageKey, cancellationToken)
            ?? throw new NotFoundException("Message attachment file not found.");

        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.CacheControl = "private, max-age=3600";

        return File(stream, record.ContentType);
    }

    /// <summary>
    /// Serves a validated user profile avatar image strictly scoped to the user's active avatar record.
    /// </summary>
    [HttpGet("avatars/{userId:guid}/{fileName}")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<IActionResult> GetUserAvatar(
        Guid userId,
        string fileName,
        CancellationToken cancellationToken)
    {
        var storageKey = $"{MediaStoragePaths.AvatarsRootSegment}/{userId:N}/{fileName}";
        if (!MediaStoragePaths.IsValidAvatarStorageKey(userId, storageKey))
        {
            throw new NotFoundException("Profile avatar not found.");
        }

        var expectedUrl = MediaStoragePaths.BuildAvatarPublicUrl(userId, fileName);
        var isCurrentActiveAvatar = await dbContext.Users
            .AsNoTracking()
            .AnyAsync(u => u.Id == userId && u.IsActive && u.AvatarUrl == expectedUrl, cancellationToken);

        if (!isCurrentActiveAvatar)
        {
            throw new NotFoundException("Profile avatar not found.");
        }

        var stream = await fileStorage.OpenReadAsync(storageKey, cancellationToken)
            ?? throw new NotFoundException("Profile avatar file not found.");

        var extension = Path.GetExtension(fileName).ToLowerInvariant();
        var contentType = extension switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };

        Response.Headers.XContentTypeOptions = "nosniff";
        Response.Headers.CacheControl = "public, max-age=86400";

        return File(stream, contentType);
    }
}
