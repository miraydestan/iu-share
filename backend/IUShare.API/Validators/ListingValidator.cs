using IUShare.API.DTOs.Listings;
using IUShare.API.Exceptions;
using IUShare.API.Models.Enums;

namespace IUShare.API.Validators;

public static class ListingValidator
{
    private static readonly HashSet<string> AllowedImageContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif"
    };

    private static readonly HashSet<string> AllowedSortValues = new(StringComparer.OrdinalIgnoreCase)
    {
        "newest",
        "oldest",
        "price_asc",
        "price_desc",
        "popularity"
    };

    public static void ValidateFilterQuery(ListingFilterQuery query)
    {
        var errors = new Dictionary<string, List<string>>();

        if (query.Type.HasValue && !Enum.IsDefined(query.Type.Value))
        {
            AddError(errors, "type", "Invalid listing type.");
        }

        if (query.Category.HasValue && !Enum.IsDefined(query.Category.Value))
        {
            AddError(errors, "category", "Invalid listing category.");
        }

        if (query.Condition.HasValue && !Enum.IsDefined(query.Condition.Value))
        {
            AddError(errors, "condition", "Invalid listing condition.");
        }

        if (query.Status.HasValue && !Enum.IsDefined(query.Status.Value))
        {
            AddError(errors, "status", "Invalid listing status.");
        }

        if (query.MinPrice is < 0)
        {
            AddError(errors, "minPrice", "Minimum price cannot be negative.");
        }

        if (query.MaxPrice is < 0)
        {
            AddError(errors, "maxPrice", "Maximum price cannot be negative.");
        }

        if (query.MinPrice.HasValue && query.MaxPrice.HasValue && query.MinPrice > query.MaxPrice)
        {
            AddError(errors, "minPrice", "Minimum price cannot exceed maximum price.");
        }

        if (!string.IsNullOrWhiteSpace(query.SortBy) && !AllowedSortValues.Contains(query.SortBy.Trim()))
        {
            AddError(
                errors,
                "sortBy",
                "SortBy must be one of: newest, oldest, price_asc, price_desc, popularity.");
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateListingPayload(
        string? title,
        string? description,
        ListingCategory category,
        ListingType type,
        ListingCondition? condition,
        decimal? price,
        string? currency,
        bool isFree,
        RentalPeriod? rentalPeriod,
        string? durationText,
        int? durationDays,
        string? location)
    {
        var errors = new Dictionary<string, List<string>>();

        if (string.IsNullOrWhiteSpace(title))
        {
            AddError(errors, "title", "Title is required.");
        }
        else if (title.Trim().Length > 160)
        {
            AddError(errors, "title", "Title must not exceed 160 characters.");
        }

        if (string.IsNullOrWhiteSpace(description))
        {
            AddError(errors, "description", "Description is required.");
        }

        if (!Enum.IsDefined(category))
        {
            AddError(errors, "category", "Invalid listing category.");
        }

        if (!Enum.IsDefined(type))
        {
            AddError(errors, "type", "Invalid listing type.");
        }

        if (condition.HasValue && !Enum.IsDefined(condition.Value))
        {
            AddError(errors, "condition", "Invalid listing condition.");
        }

        if (rentalPeriod.HasValue && !Enum.IsDefined(rentalPeriod.Value))
        {
            AddError(errors, "rentalPeriod", "Invalid rental period.");
        }

        if (price is < 0)
        {
            AddError(errors, "price", "Price cannot be negative.");
        }

        if (price is > 99_999_999.99m)
        {
            AddError(errors, "price", "Price exceeds the maximum supported value (99,999,999.99).");
        }

        if (!string.IsNullOrWhiteSpace(currency))
        {
            var normalizedCurrency = currency.Trim();
            if (normalizedCurrency.Length != 3 || !normalizedCurrency.All(char.IsLetter))
            {
                AddError(errors, "currency", "Currency must be a 3-letter ISO code (e.g., TRY).");
            }
        }

        if (!string.IsNullOrWhiteSpace(durationText) && durationText.Trim().Length > 100)
        {
            AddError(errors, "durationText", "DurationText must not exceed 100 characters.");
        }

        if (durationDays is <= 0)
        {
            AddError(errors, "durationDays", "DurationDays must be greater than zero.");
        }

        if (string.IsNullOrWhiteSpace(location))
        {
            AddError(errors, "location", "Location is required.");
        }
        else if (location.Trim().Length > 150)
        {
            AddError(errors, "location", "Location must not exceed 150 characters.");
        }

        switch (type)
        {
            case ListingType.Sale:
                if (!condition.HasValue)
                {
                    AddError(errors, "condition", "Sale listings require a condition (New or Used).");
                }

                if (rentalPeriod.HasValue)
                {
                    AddError(errors, "rentalPeriod", "Sale listings cannot specify a rental period.");
                }

                if (isFree)
                {
                    if (price.HasValue)
                    {
                        AddError(errors, "price", "Free sale listings must have a null price.");
                    }
                }
                else if (!price.HasValue || price <= 0)
                {
                    AddError(errors, "price", "Paid sale listings require a price greater than zero.");
                }
                break;

            case ListingType.Rent:
                if (!condition.HasValue)
                {
                    AddError(errors, "condition", "Rent listings require a condition (New or Used).");
                }

                if (isFree)
                {
                    AddError(errors, "isFree", "Rent listings cannot be marked as free.");
                }

                if (!price.HasValue || price <= 0)
                {
                    AddError(errors, "price", "Rent listings require a price greater than zero.");
                }

                if (!rentalPeriod.HasValue)
                {
                    AddError(errors, "rentalPeriod", "Rent listings require a rental period (Daily, Weekly, or Monthly).");
                }
                break;

            case ListingType.BorrowNeed:
                if (!isFree)
                {
                    AddError(errors, "isFree", "BorrowNeed listings must have IsFree set to true.");
                }

                if (price.HasValue)
                {
                    AddError(errors, "price", "BorrowNeed listings must have a null price.");
                }

                if (rentalPeriod.HasValue)
                {
                    AddError(errors, "rentalPeriod", "BorrowNeed listings cannot specify a rental period.");
                }

                if (condition.HasValue)
                {
                    AddError(errors, "condition", "BorrowNeed listings cannot specify an item condition.");
                }

                if (string.IsNullOrWhiteSpace(durationText))
                {
                    AddError(errors, "durationText", "BorrowNeed listings require a duration description (e.g., '2 days').");
                }
                break;
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateAddImageRequest(AddListingImageRequest request)
    {
        var errors = new Dictionary<string, List<string>>();

        if (string.IsNullOrWhiteSpace(request.ImageUrl))
        {
            AddError(errors, "imageUrl", "ImageUrl is required.");
        }
        else
        {
            var trimmed = request.ImageUrl.Trim();
            if (trimmed.Length > 1000)
            {
                AddError(errors, "imageUrl", "ImageUrl must not exceed 1000 characters.");
            }
            else if (!Uri.TryCreate(trimmed, UriKind.Absolute, out var uri) ||
                     (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            {
                AddError(errors, "imageUrl", "ImageUrl must be a valid HTTP or HTTPS URL.");
            }
        }

        if (!string.IsNullOrWhiteSpace(request.StorageKey))
        {
            AddError(
                errors,
                "storageKey",
                "Client-supplied storage keys are not allowed. Use the multipart upload endpoint to store local media.");
        }

        if (!string.IsNullOrWhiteSpace(request.ContentType))
        {
            var contentType = request.ContentType.Trim();
            if (contentType.Length > 100)
            {
                AddError(errors, "contentType", "ContentType must not exceed 100 characters.");
            }
            else if (!AllowedImageContentTypes.Contains(contentType))
            {
                AddError(errors, "contentType", "Unsupported image content type.");
            }
        }

        if (request.FileSizeBytes is <= 0)
        {
            AddError(errors, "fileSizeBytes", "FileSizeBytes must be greater than zero.");
        }

        if (request.DisplayOrder < 0)
        {
            AddError(errors, "displayOrder", "DisplayOrder cannot be negative.");
        }

        ThrowIfErrors(errors);
    }

    private static void AddError(Dictionary<string, List<string>> errors, string key, string message)
    {
        if (!errors.TryGetValue(key, out var list))
        {
            list = [];
            errors[key] = list;
        }

        list.Add(message);
    }

    private static void ThrowIfErrors(Dictionary<string, List<string>> errors)
    {
        if (errors.Count > 0)
        {
            throw new ValidationException(errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value.ToArray()));
        }
    }
}
