using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class BorrowTransaction
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid BorrowRequestId { get; set; }

    public Guid ListingId { get; set; }

    public BorrowTransactionStatus Status { get; set; } = BorrowTransactionStatus.AwaitingHandover;

    public decimal? AgreedPrice { get; set; }

    public string Currency { get; set; } = "TRY";

    public string? HandoverLocation { get; set; }

    public DateTime? DueDateUtc { get; set; }

    public DateTime? HandedOverAtUtc { get; set; }

    public DateTime? BorrowerConfirmedReceiptAtUtc { get; set; }

    public DateTime? ReturnRequestedAtUtc { get; set; }

    public DateTime? ReturnedAtUtc { get; set; }

    public string? Notes { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public BorrowRequest BorrowRequest { get; set; } = null!;

    public Listing Listing { get; set; } = null!;
}
