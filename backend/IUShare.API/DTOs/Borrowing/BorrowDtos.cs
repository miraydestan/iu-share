using IUShare.API.DTOs.Common;
using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Borrowing;

public sealed record BorrowParticipantDto(
    Guid Id,
    string FullName,
    string? Faculty,
    string? AvatarUrl);

public sealed record BorrowListingRefDto(
    Guid Id,
    string Title,
    ListingType Type,
    ListingStatus Status,
    decimal? Price,
    string Currency,
    string Location);

public sealed record BorrowRequestDto(
    Guid Id,
    Guid ListingId,
    BorrowListingRefDto Listing,
    BorrowParticipantDto Borrower,
    BorrowParticipantDto Lender,
    Guid InitiatedByUserId,
    BorrowRequestStatus Status,
    DateTime? RequestedStartDateUtc,
    DateTime? RequestedEndDateUtc,
    int? RequestedDurationDays,
    string? RequestedDurationText,
    string? Message,
    string? ResponseNote,
    DateTime? RespondedAtUtc,
    Guid? TransactionId,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record BorrowTransactionDto(
    Guid Id,
    Guid BorrowRequestId,
    Guid ListingId,
    BorrowListingRefDto Listing,
    BorrowParticipantDto Borrower,
    BorrowParticipantDto Lender,
    BorrowTransactionStatus Status,
    decimal? AgreedPrice,
    string Currency,
    string? HandoverLocation,
    DateTime? DueDateUtc,
    DateTime? HandedOverAtUtc,
    DateTime? BorrowerConfirmedReceiptAtUtc,
    DateTime? ReturnRequestedAtUtc,
    DateTime? ReturnedAtUtc,
    string? Notes,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record BorrowApprovalResultDto(
    BorrowRequestDto Request,
    BorrowTransactionDto Transaction,
    int RejectedCompetingRequestsCount);

public sealed record CreateBorrowRequestRequest(
    Guid ListingId,
    DateTime? RequestedStartDateUtc,
    DateTime? RequestedEndDateUtc,
    int? RequestedDurationDays,
    string? RequestedDurationText,
    string? Message);

public sealed record ApproveBorrowRequestRequest(
    string? ResponseNote,
    decimal? AgreedPrice,
    string? HandoverLocation,
    DateTime? DueDateUtc,
    string? Notes);

public sealed record RejectBorrowRequestRequest(string? ResponseNote);

public sealed record RecordHandoverRequest(
    string? HandoverLocation,
    DateTime? DueDateUtc,
    string? Notes);

public sealed record ConfirmReturnRequest(string? Notes);

public sealed record UpdateBorrowTransactionStatusRequest(
    BorrowTransactionStatus Status,
    string? Notes);

public sealed record ResolveBorrowDisputeRequest(
    BorrowTransactionStatus ResolutionStatus,
    string? Notes);

public sealed record BorrowRequestFilterQuery : PaginationQuery
{
    public BorrowRequestStatus? Status { get; init; }
}

public sealed record BorrowTransactionFilterQuery : PaginationQuery
{
    /// <summary>
    /// Optional role filter: borrower or lender.
    /// </summary>
    public string? Role { get; init; }

    public BorrowTransactionStatus? Status { get; init; }
}
