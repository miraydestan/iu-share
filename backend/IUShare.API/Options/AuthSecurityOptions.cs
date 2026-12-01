namespace IUShare.API.Options;

public sealed class AuthSecurityOptions
{
    public const string SectionName = "AuthSecurity";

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
}
