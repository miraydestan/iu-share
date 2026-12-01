namespace IUShare.API.Models;

public class Favorite
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    public Guid ListingId { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public User User { get; set; } = null!;

    public Listing Listing { get; set; } = null!;
}
