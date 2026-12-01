namespace IUShare.API.Models;

public class RefreshToken
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid UserId { get; set; }

    /// <summary>
    /// Cryptographic hash (e.g., SHA-256/HMAC-SHA256) of the opaque refresh token.
    /// Plaintext refresh tokens must never be persisted.
    /// </summary>
    public string TokenHash { get; set; } = string.Empty;

    /// <summary>
    /// Shared session family identifier for rotation tracking and replay/reuse revocation.
    /// </summary>
    public Guid FamilyId { get; set; }

    public Guid? ReplacedByTokenId { get; set; }

    public DateTime ExpiresAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime? RevokedAtUtc { get; set; }

    public string? RevokedReason { get; set; }

    public string? DeviceName { get; set; }

    public string? CreatedByIp { get; set; }

    public User User { get; set; } = null!;

    public RefreshToken? ReplacedByToken { get; set; }
}
