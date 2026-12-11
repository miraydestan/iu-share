namespace IUShare.API.Options;

public sealed class AuthSecurityOptions
{
    public const string SectionName = "AuthSecurity";

    /// <summary>
    /// Dedicated server-side secret pepper (>= 32 UTF-8 bytes) used exclusively for keyed HMAC-SHA256
    /// hashing of low-entropy OTP codes (email verification and password reset).
    /// Must be independent of Jwt:SigningKey and supplied via .NET User Secrets or environment variables.
    /// </summary>
    public string OtpPepper { get; set; } = string.Empty;

    /// <summary>
    /// Exact university email domains permitted for student/staff registration.
    /// Configured via appsettings.json (initialized empty here to avoid ConfigurationBinder appending duplicates).
    /// </summary>
    public string[] AllowedEmailDomains { get; set; } = [];

    public bool AllowEmailSubaddressing { get; set; }

    public int EmailVerificationCodeLength { get; set; } = 6;

    public int EmailVerificationTokenExpirationMinutes { get; set; } = 15;

    public int EmailVerificationResendCooldownSeconds { get; set; } = 60;

    public int MaxEmailVerificationAttempts { get; set; } = 5;

    public int PasswordResetTokenExpirationMinutes { get; set; } = 15;

    public int PasswordResetResendCooldownSeconds { get; set; } = 60;

    public int MaxPasswordResetAttempts { get; set; } = 5;

    public int MaxFailedLoginAttempts { get; set; } = 5;

    public int LockoutDurationMinutes { get; set; } = 15;

    public int MinPasswordLength { get; set; } = 8;

    public int MaxPasswordLength { get; set; } = 128;

    public bool RequireVerifiedEmailForLogin { get; set; } = true;

    public int MaxActiveRefreshTokensPerUser { get; set; } = 10;

    public int RegisterRateLimitPermits { get; set; } = 10;

    public int RegisterRateLimitWindowMinutes { get; set; } = 15;

    public int LoginRateLimitPermits { get; set; } = 15;

    public int LoginRateLimitWindowMinutes { get; set; } = 5;

    public int OtpRateLimitPermits { get; set; } = 10;

    public int OtpRateLimitWindowMinutes { get; set; } = 5;

    public int RefreshRateLimitPermits { get; set; } = 30;

    public int RefreshRateLimitWindowMinutes { get; set; } = 5;

    public string ActiveTermsVersion { get; set; } = "1.0";

    public bool OtpCleanupEnabled { get; set; } = true;

    public int OtpCleanupIntervalMinutes { get; set; } = 30;

    public int OtpCleanupGraceMinutes { get; set; } = 5;

    public int OtpCleanupBatchSize { get; set; } = 500;
}
