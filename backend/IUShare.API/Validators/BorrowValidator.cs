using IUShare.API.DTOs.Borrowing;
using IUShare.API.Exceptions;
using IUShare.API.Models.Enums;

namespace IUShare.API.Validators;

public static class BorrowValidator
{
    public static void ValidateCreateRequest(CreateBorrowRequestRequest request)
    {
        var errors = new Dictionary<string, List<string>>();

        if (request.ListingId == Guid.Empty)
        {
            AddError(errors, "listingId", "ListingId is required.");
        }

        var hasStart = request.RequestedStartDateUtc.HasValue;
        var hasEnd = request.RequestedEndDateUtc.HasValue;

        if (hasStart != hasEnd)
        {
            AddError(
                errors,
                "requestedStartDateUtc",
                "RequestedStartDateUtc and RequestedEndDateUtc must either both be provided or both be omitted.");
        }
        else if (hasStart && hasEnd)
        {
            var start = request.RequestedStartDateUtc!.Value;
            var end = request.RequestedEndDateUtc!.Value;

            if (start.Kind != DateTimeKind.Utc)
            {
                AddError(errors, "requestedStartDateUtc", "RequestedStartDateUtc must use UTC.");
            }

            if (end.Kind != DateTimeKind.Utc)
            {
                AddError(errors, "requestedEndDateUtc", "RequestedEndDateUtc must use UTC.");
            }

            if (end <= start)
            {
                AddError(errors, "requestedEndDateUtc", "RequestedEndDateUtc must be later than RequestedStartDateUtc.");
            }
        }

        if (request.RequestedDurationDays is <= 0)
        {
            AddError(errors, "requestedDurationDays", "RequestedDurationDays must be greater than zero.");
        }

        if (!string.IsNullOrWhiteSpace(request.RequestedDurationText) &&
            request.RequestedDurationText.Trim().Length > 100)
        {
            AddError(errors, "requestedDurationText", "RequestedDurationText must not exceed 100 characters.");
        }

        if (!string.IsNullOrWhiteSpace(request.Message) && request.Message.Trim().Length > 1000)
        {
            AddError(errors, "message", "Message must not exceed 1000 characters.");
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateApproveRequest(ApproveBorrowRequestRequest? request, ListingType listingType)
    {
        if (request is null)
        {
            return;
        }

        var errors = new Dictionary<string, List<string>>();

        if (!string.IsNullOrWhiteSpace(request.ResponseNote) && request.ResponseNote.Trim().Length > 500)
        {
            AddError(errors, "responseNote", "ResponseNote must not exceed 500 characters.");
        }

        if (request.AgreedPrice is < 0)
        {
            AddError(errors, "agreedPrice", "AgreedPrice cannot be negative.");
        }

        if (request.AgreedPrice is > 99_999_999.99m)
        {
            AddError(errors, "agreedPrice", "AgreedPrice exceeds the maximum supported value.");
        }

        if (listingType == ListingType.BorrowNeed && request.AgreedPrice is > 0)
        {
            AddError(errors, "agreedPrice", "BorrowNeed transactions are free and cannot have a positive agreed price.");
        }

        if (!string.IsNullOrWhiteSpace(request.HandoverLocation) && request.HandoverLocation.Trim().Length > 150)
        {
            AddError(errors, "handoverLocation", "HandoverLocation must not exceed 150 characters.");
        }

        if (request.DueDateUtc.HasValue && request.DueDateUtc.Value.Kind != DateTimeKind.Utc)
        {
            AddError(errors, "dueDateUtc", "DueDateUtc must use UTC.");
        }

        if (!string.IsNullOrWhiteSpace(request.Notes) && request.Notes.Trim().Length > 1000)
        {
            AddError(errors, "notes", "Notes must not exceed 1000 characters.");
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateHandoverRequest(RecordHandoverRequest? request)
    {
        if (request is null)
        {
            return;
        }

        var errors = new Dictionary<string, List<string>>();

        if (!string.IsNullOrWhiteSpace(request.HandoverLocation) && request.HandoverLocation.Trim().Length > 150)
        {
            AddError(errors, "handoverLocation", "HandoverLocation must not exceed 150 characters.");
        }

        if (request.DueDateUtc.HasValue && request.DueDateUtc.Value.Kind != DateTimeKind.Utc)
        {
            AddError(errors, "dueDateUtc", "DueDateUtc must use UTC.");
        }

        if (!string.IsNullOrWhiteSpace(request.Notes) && request.Notes.Trim().Length > 1000)
        {
            AddError(errors, "notes", "Notes must not exceed 1000 characters.");
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateNotes(string? notes, string fieldName = "notes", int maxLength = 1000)
    {
        if (!string.IsNullOrWhiteSpace(notes) && notes.Trim().Length > maxLength)
        {
            throw new ValidationException(fieldName, $"{fieldName} must not exceed {maxLength} characters.");
        }
    }

    public static void ValidateResolveDisputeRequest(ResolveBorrowDisputeRequest request)
    {
        var errors = new Dictionary<string, List<string>>();

        if (!Enum.IsDefined(request.ResolutionStatus) ||
            request.ResolutionStatus is not (BorrowTransactionStatus.Returned or BorrowTransactionStatus.Cancelled))
        {
            AddError(
                errors,
                "resolutionStatus",
                "ResolutionStatus must be 'Returned' or 'Cancelled'.");
        }

        if (!string.IsNullOrWhiteSpace(request.Notes) && request.Notes.Trim().Length > 1000)
        {
            AddError(errors, "notes", "Notes must not exceed 1000 characters.");
        }

        ThrowIfErrors(errors);
    }

    public static void ValidateRequestFilterQuery(BorrowRequestFilterQuery query)
    {
        if (query.Status.HasValue && !Enum.IsDefined(query.Status.Value))
        {
            throw new ValidationException("status", "Invalid borrow request status.");
        }
    }

    public static void ValidateTransactionFilterQuery(BorrowTransactionFilterQuery query)
    {
        if (query.Status.HasValue && !Enum.IsDefined(query.Status.Value))
        {
            throw new ValidationException("status", "Invalid borrow transaction status.");
        }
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
