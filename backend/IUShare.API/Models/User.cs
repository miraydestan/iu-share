using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class User
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public string Email { get; set; } = string.Empty;

    public string? PasswordHash { get; set; }

    public string FullName { get; set; } = string.Empty;

    public string University { get; set; } = "İstanbul Üniversitesi";

    public string? Faculty { get; set; }

    public string? Department { get; set; }

    public string? Grade { get; set; }

    public string? AvatarUrl { get; set; }

    public UserRole Role { get; set; } = UserRole.Student;

    public bool IsEmailVerified { get; set; }

    public bool IsVerifiedStudent { get; set; }

    public bool IsActive { get; set; } = true;

    public DateTime? LastLoginAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public ICollection<Listing> Listings { get; set; } = new List<Listing>();

    public ICollection<Favorite> Favorites { get; set; } = new List<Favorite>();

    public ICollection<Notification> Notifications { get; set; } = new List<Notification>();

    public ICollection<BorrowRequest> BorrowRequestsAsBorrower { get; set; } = new List<BorrowRequest>();

    public ICollection<BorrowRequest> BorrowRequestsAsLender { get; set; } = new List<BorrowRequest>();

    public ICollection<Conversation> ConversationsAsOwner { get; set; } = new List<Conversation>();

    public ICollection<Conversation> ConversationsAsParticipant { get; set; } = new List<Conversation>();
}
