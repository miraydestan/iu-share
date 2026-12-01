namespace IUShare.API.Models;

public class PasswordResetToken
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    /// <summary>
    /// Cryptographic hash of the password reset OTP/token. Plaintext values must never be persisted.
    /// </summary>
    public string TokenHash { get; set; } = string.Empty;

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime? ConsumedAtUtc { get; set; }

    /// <summary>
    /// Set when a pending token is superseded (e.g., on new reset request) or invalidated after max failed attempts,
    /// distinguishing revocation from successful consumption.
    /// </summary>
    public DateTime? RevokedAtUtc { get; set; }

    public int AttemptCount { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public string? RequestedByIp { get; set; }

    public User User { get; set; } = null!;
}
