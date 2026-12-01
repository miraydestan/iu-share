namespace IUShare.API.Options;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    public string Issuer { get; set; } = "IUShare.API";

    public string Audience { get; set; } = "IUShare.Mobile";

    /// <summary>
    /// Symmetric HMAC signing key (>= 32 UTF-8 bytes / 256 bits).
    /// Must be provided via .NET User Secrets or environment variables; never hardcode in source control.
    /// </summary>
    public string SigningKey { get; set; } = string.Empty;

    public int AccessTokenExpirationMinutes { get; set; } = 15;

    public int RefreshTokenExpirationDays { get; set; } = 14;

    public int ClockSkewSeconds { get; set; } = 30;
}
