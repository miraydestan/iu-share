namespace IUShare.API.Models;

public class Conversation
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid ListingId { get; set; }

    public Guid ListingOwnerId { get; set; }

    public Guid ParticipantUserId { get; set; }

    public DateTime? LastMessageAtUtc { get; set; }

    public DateTime? OwnerDeletedAtUtc { get; set; }

    public DateTime? ParticipantDeletedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public Listing Listing { get; set; } = null!;

    public User ListingOwner { get; set; } = null!;

    public User ParticipantUser { get; set; } = null!;

    public ICollection<Message> Messages { get; set; } = new List<Message>();
}
