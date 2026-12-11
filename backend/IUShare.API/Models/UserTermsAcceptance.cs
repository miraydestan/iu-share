namespace IUShare.API.Models;

public class UserTermsAcceptance
{
    public Guid Id { get; set; }

    public Guid UserId { get; set; }

    public string TermsVersion { get; set; } = string.Empty;

    public DateTime AcceptedAtUtc { get; set; }

    public User User { get; set; } = null!;
}
