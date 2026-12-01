using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class BorrowRequest
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid ListingId { get; set; }

    public Guid BorrowerId { get; set; }

    public Guid LenderId { get; set; }

    public Guid InitiatedByUserId { get; set; }

    public BorrowRequestStatus Status { get; set; } = BorrowRequestStatus.Pending;

    public DateTime? RequestedStartDateUtc { get; set; }

    public DateTime? RequestedEndDateUtc { get; set; }

    public int? RequestedDurationDays { get; set; }

    public string? RequestedDurationText { get; set; }

    public string? Message { get; set; }

    public string? ResponseNote { get; set; }

    public DateTime? RespondedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public Listing Listing { get; set; } = null!;

    public User Borrower { get; set; } = null!;

    public User Lender { get; set; } = null!;

    public User InitiatedByUser { get; set; } = null!;

    public BorrowTransaction? Transaction { get; set; }
}
