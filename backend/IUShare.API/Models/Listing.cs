using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class Listing
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid OwnerId { get; set; }

    public string Title { get; set; } = string.Empty;

    public string Description { get; set; } = string.Empty;

    public ListingCategory Category { get; set; }

    public ListingType Type { get; set; }

    public ListingStatus Status { get; set; } = ListingStatus.Active;

    public ListingCondition? Condition { get; set; }

    public decimal? Price { get; set; }

    public string Currency { get; set; } = "TRY";

    public bool IsFree { get; set; }

    public RentalPeriod? RentalPeriod { get; set; }

    public string? DurationText { get; set; }

    public int? DurationDays { get; set; }

    public string Location { get; set; } = string.Empty;

    public int ViewCount { get; set; }

    public bool IsDeleted { get; set; }

    public DateTime? DeletedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public User Owner { get; set; } = null!;

    public ICollection<ListingImage> Images { get; set; } = new List<ListingImage>();

    public ICollection<Favorite> Favorites { get; set; } = new List<Favorite>();

    public ICollection<BorrowRequest> BorrowRequests { get; set; } = new List<BorrowRequest>();

    public ICollection<BorrowTransaction> BorrowTransactions { get; set; } = new List<BorrowTransaction>();

    public ICollection<Conversation> Conversations { get; set; } = new List<Conversation>();
}
