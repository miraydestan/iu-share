using IUShare.API.DTOs.Common;
using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Listings;

public sealed record ListingOwnerDto(
    Guid Id,
    string FullName,
    string University,
    string? Faculty,
    string? AvatarUrl,
    bool IsVerifiedStudent);

public sealed record ListingImageDto(
    Guid Id,
    Guid ListingId,
    string ImageUrl,
    string? ContentType,
    long? FileSizeBytes,
    int DisplayOrder,
    bool IsPrimary,
    DateTime CreatedAtUtc);

public sealed record ListingSummaryDto(
    Guid Id,
    Guid OwnerId,
    string Title,
    ListingCategory Category,
    ListingType Type,
    ListingStatus Status,
    ListingCondition? Condition,
    decimal? Price,
    string Currency,
    bool IsFree,
    RentalPeriod? RentalPeriod,
    string? DurationText,
    int? DurationDays,
    string Location,
    int ViewCount,
    string? PrimaryImageUrl,
    ListingOwnerDto Owner,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record ListingDetailDto(
    Guid Id,
    Guid OwnerId,
    string Title,
    string Description,
    ListingCategory Category,
    ListingType Type,
    ListingStatus Status,
    ListingCondition? Condition,
    decimal? Price,
    string Currency,
    bool IsFree,
    RentalPeriod? RentalPeriod,
    string? DurationText,
    int? DurationDays,
    string Location,
    int ViewCount,
    ListingOwnerDto Owner,
    IReadOnlyList<ListingImageDto> Images,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record ListingFilterQuery : PaginationQuery
{
    public string? Search { get; init; }

    public ListingType? Type { get; init; }

    public ListingCategory? Category { get; init; }

    public ListingCondition? Condition { get; init; }

    public ListingStatus? Status { get; init; }

    public bool? IsFree { get; init; }

    public decimal? MinPrice { get; init; }

    public decimal? MaxPrice { get; init; }

    public string? Location { get; init; }

    public string? Faculty { get; init; }

    public Guid? OwnerId { get; init; }

    /// <summary>
    /// Supported values: newest, oldest, price_asc, price_desc, popularity.
    /// </summary>
    public string? SortBy { get; init; }
}

public sealed record CreateListingRequest(
    string Title,
    string Description,
    ListingCategory Category,
    ListingType Type,
    ListingCondition? Condition,
    decimal? Price,
    string? Currency,
    bool IsFree,
    RentalPeriod? RentalPeriod,
    string? DurationText,
    int? DurationDays,
    string Location);

public sealed record UpdateListingRequest(
    string Title,
    string Description,
    ListingCategory Category,
    ListingType Type,
    ListingCondition? Condition,
    decimal? Price,
    string? Currency,
    bool IsFree,
    RentalPeriod? RentalPeriod,
    string? DurationText,
    int? DurationDays,
    string Location);

public sealed record UpdateListingStatusRequest(ListingStatus Status);

public sealed record ListingViewCountResponse(Guid ListingId, int ViewCount);

public sealed record AddListingImageRequest(
    string ImageUrl,
    string? StorageKey,
    string? ContentType,
    long? FileSizeBytes,
    int DisplayOrder,
    bool IsPrimary);

public sealed record UpdateListingImageOrderRequest(int DisplayOrder);
