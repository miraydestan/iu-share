using System.Net.Mail;
using System.Text;
using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

public sealed class JwtOptionsValidator : IValidateOptions<JwtOptions>
{
    private const int MinimumSigningKeyBytes = 32;
    private const int MinimumDistinctSigningKeyCharacters = 8;

    public ValidateOptionsResult Validate(string? name, JwtOptions options)
    {
        var failures = new List<string>();

        if (string.IsNullOrWhiteSpace(options.Issuer))
        {
            failures.Add("Jwt:Issuer must be configured.");
        }

        if (string.IsNullOrWhiteSpace(options.Audience))
        {
            failures.Add("Jwt:Audience must be configured.");
        }

        if (string.IsNullOrWhiteSpace(options.SigningKey))
        {
            failures.Add(
                "Jwt:SigningKey must be configured via .NET User Secrets or environment variables.");
        }
        else
        {
            if (!string.Equals(options.SigningKey, options.SigningKey.Trim(), StringComparison.Ordinal))
            {
                failures.Add("Jwt:SigningKey must not contain leading or trailing whitespace.");
            }

            if (Encoding.UTF8.GetByteCount(options.SigningKey) < MinimumSigningKeyBytes)
            {
                failures.Add(
                    $"Jwt:SigningKey must be at least {MinimumSigningKeyBytes} UTF-8 bytes (256 bits).");
            }

            if (options.SigningKey.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase) ||
                options.SigningKey.Contains("YOUR_SECRET", StringComparison.OrdinalIgnoreCase))
            {
                failures.Add("Jwt:SigningKey must not use a placeholder value.");
            }

            if (options.SigningKey.Distinct().Count() < MinimumDistinctSigningKeyCharacters)
            {
                failures.Add(
                    $"Jwt:SigningKey has insufficient entropy (must contain at least {MinimumDistinctSigningKeyCharacters} distinct characters).");
            }
        }

        if (options.AccessTokenExpirationMinutes is < 1 or > 120)
        {
            failures.Add("Jwt:AccessTokenExpirationMinutes must be between 1 and 120.");
        }

        if (options.RefreshTokenExpirationDays is < 1 or > 90)
        {
            failures.Add("Jwt:RefreshTokenExpirationDays must be between 1 and 90.");
        }

        if (options.ClockSkewSeconds is < 0 or > 300)
        {
            failures.Add("Jwt:ClockSkewSeconds must be between 0 and 300.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }
}

public sealed class EmailOptionsValidator(IHostEnvironment hostEnvironment) : IValidateOptions<EmailOptions>
{
    private bool IsDevelopmentOrTesting =>
        hostEnvironment.IsDevelopment() || hostEnvironment.IsEnvironment("Testing");

    public ValidateOptionsResult Validate(string? name, EmailOptions options)
    {
        var failures = new List<string>();

        var isConsole = string.Equals(options.Provider, EmailOptions.ConsoleProvider, StringComparison.OrdinalIgnoreCase);
        var isSmtp = string.Equals(options.Provider, EmailOptions.SmtpProvider, StringComparison.OrdinalIgnoreCase);

        if (!isConsole && !isSmtp)
        {
            failures.Add(
                $"Email:Provider must be either '{EmailOptions.ConsoleProvider}' or '{EmailOptions.SmtpProvider}'.");
        }

        if (isConsole && !IsDevelopmentOrTesting)
        {
            failures.Add(
                $"Email:Provider '{EmailOptions.ConsoleProvider}' is permitted only in Development and Testing environments.");
        }

        ValidateFromAddress(options.FromAddress, failures);

        if (string.IsNullOrWhiteSpace(options.FromName))
        {
            failures.Add("Email:FromName must be configured.");
        }

        if (options.TimeoutSeconds is < 5 or > 120)
        {
            failures.Add("Email:TimeoutSeconds must be between 5 and 120.");
        }

        if (isSmtp)
        {
            if (string.IsNullOrWhiteSpace(options.SmtpHost))
            {
                failures.Add("Email:SmtpHost is required when Email:Provider is 'Smtp'.");
            }
            else if (!string.Equals(options.SmtpHost, options.SmtpHost.Trim(), StringComparison.Ordinal) ||
                     Uri.CheckHostName(options.SmtpHost) == UriHostNameType.Unknown)
            {
                failures.Add("Email:SmtpHost must be a valid hostname or IP address without surrounding whitespace.");
            }

            if (options.SmtpPort is < 1 or > 65535)
            {
                failures.Add("Email:SmtpPort must be between 1 and 65535.");
            }

            if (!Enum.IsDefined(options.SecurityMode))
            {
                failures.Add("Email:SecurityMode must be one of: None, StartTls, SslOnConnect.");
            }
            else if (!IsDevelopmentOrTesting && options.SecurityMode == SmtpSecurityMode.None)
            {
                failures.Add(
                    "Email:SecurityMode 'None' is permitted only in Development and Testing. Use 'StartTls' or 'SslOnConnect'.");
            }

            var hasUsername = !string.IsNullOrWhiteSpace(options.Username);
            var hasPassword = !string.IsNullOrWhiteSpace(options.Password);
            if (hasUsername != hasPassword)
            {
                failures.Add("Email:Username and Email:Password must either both be set or both be omitted.");
            }
            else if (hasPassword &&
                     (options.Password!.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase) ||
                      options.Password.Contains("YOUR_SECRET", StringComparison.OrdinalIgnoreCase)))
            {
                failures.Add("Email:Password must not use a placeholder value.");
            }
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }

    private void ValidateFromAddress(string? fromAddress, List<string> failures)
    {
        if (string.IsNullOrWhiteSpace(fromAddress))
        {
            failures.Add("Email:FromAddress must be configured.");
            return;
        }

        if (fromAddress.Any(char.IsWhiteSpace) ||
            fromAddress.Contains('<') ||
            fromAddress.Contains('>'))
        {
            failures.Add("Email:FromAddress must be a plain email address without whitespace or display-name syntax.");
            return;
        }

        var atIndex = fromAddress.IndexOf('@');
        if (atIndex <= 0 || atIndex != fromAddress.LastIndexOf('@') ||
            !MailAddress.TryCreate(fromAddress, out var parsed) ||
            !string.Equals(parsed.Address, fromAddress, StringComparison.OrdinalIgnoreCase) ||
            !string.IsNullOrEmpty(parsed.DisplayName) ||
            !parsed.Host.Contains('.') ||
            parsed.Host.StartsWith('.') ||
            parsed.Host.EndsWith('.'))
        {
            failures.Add("Email:FromAddress must be a valid plain email address.");
            return;
        }

        if (!IsDevelopmentOrTesting &&
            parsed.Host.EndsWith(".local", StringComparison.OrdinalIgnoreCase))
        {
            failures.Add("Email:FromAddress must not use a '.local' domain outside Development and Testing.");
        }
    }
}

public sealed class AuthSecurityOptionsValidator(IConfiguration? configuration = null)
    : IValidateOptions<AuthSecurityOptions>
{
    private const int MinimumOtpPepperBytes = 32;
    private const int MinimumDistinctOtpPepperCharacters = 8;

    public ValidateOptionsResult Validate(string? name, AuthSecurityOptions options)
    {
        var failures = new List<string>();

        if (string.IsNullOrWhiteSpace(options.OtpPepper))
        {
            failures.Add(
                "AuthSecurity:OtpPepper must be configured via .NET User Secrets or environment variables.");
        }
        else
        {
            if (!string.Equals(options.OtpPepper, options.OtpPepper.Trim(), StringComparison.Ordinal))
            {
                failures.Add("AuthSecurity:OtpPepper must not contain leading or trailing whitespace.");
            }

            if (Encoding.UTF8.GetByteCount(options.OtpPepper) < MinimumOtpPepperBytes)
            {
                failures.Add(
                    $"AuthSecurity:OtpPepper must be at least {MinimumOtpPepperBytes} UTF-8 bytes (256 bits).");
            }

            if (options.OtpPepper.Contains("CHANGE_ME", StringComparison.OrdinalIgnoreCase) ||
                options.OtpPepper.Contains("YOUR_SECRET", StringComparison.OrdinalIgnoreCase))
            {
                failures.Add("AuthSecurity:OtpPepper must not use a placeholder value.");
            }

            if (options.OtpPepper.Distinct().Count() < MinimumDistinctOtpPepperCharacters)
            {
                failures.Add(
                    $"AuthSecurity:OtpPepper has insufficient entropy (must contain at least {MinimumDistinctOtpPepperCharacters} distinct characters).");
            }

            var jwtSigningKey = configuration?[$"{JwtOptions.SectionName}:{nameof(JwtOptions.SigningKey)}"];
            if (!string.IsNullOrEmpty(jwtSigningKey) &&
                string.Equals(options.OtpPepper, jwtSigningKey, StringComparison.Ordinal))
            {
                failures.Add("AuthSecurity:OtpPepper must be independent of Jwt:SigningKey.");
            }
        }

        if (options.AllowedEmailDomains is null || options.AllowedEmailDomains.Length == 0)
        {
            failures.Add("AuthSecurity:AllowedEmailDomains must contain at least one allowed university domain.");
        }
        else
        {
            var seenDomains = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var domain in options.AllowedEmailDomains)
            {
                if (!IsValidDnsDomain(domain))
                {
                    failures.Add($"AuthSecurity:AllowedEmailDomains contains invalid DNS domain '{domain}'.");
                    continue;
                }

                if (!seenDomains.Add(domain))
                {
                    failures.Add($"AuthSecurity:AllowedEmailDomains contains duplicate domain '{domain}'.");
                }
            }
        }

        if (options.EmailVerificationCodeLength is < 6 or > 8)
        {
            failures.Add("AuthSecurity:EmailVerificationCodeLength must be between 6 and 8.");
        }

        if (options.EmailVerificationTokenExpirationMinutes is < 5 or > 60)
        {
            failures.Add("AuthSecurity:EmailVerificationTokenExpirationMinutes must be between 5 and 60.");
        }

        if (options.EmailVerificationResendCooldownSeconds is < 10 or > 600)
        {
            failures.Add("AuthSecurity:EmailVerificationResendCooldownSeconds must be between 10 and 600.");
        }

        if (options.MaxEmailVerificationAttempts is < 1 or > 10)
        {
            failures.Add("AuthSecurity:MaxEmailVerificationAttempts must be between 1 and 10.");
        }

        if (options.PasswordResetTokenExpirationMinutes is < 5 or > 60)
        {
            failures.Add("AuthSecurity:PasswordResetTokenExpirationMinutes must be between 5 and 60.");
        }

        if (options.PasswordResetResendCooldownSeconds is < 10 or > 600)
        {
            failures.Add("AuthSecurity:PasswordResetResendCooldownSeconds must be between 10 and 600.");
        }

        if (options.MaxPasswordResetAttempts is < 1 or > 10)
        {
            failures.Add("AuthSecurity:MaxPasswordResetAttempts must be between 1 and 10.");
        }

        if (options.MaxFailedLoginAttempts is < 3 or > 20)
        {
            failures.Add("AuthSecurity:MaxFailedLoginAttempts must be between 3 and 20.");
        }

        if (options.LockoutDurationMinutes is < 1 or > 1440)
        {
            failures.Add("AuthSecurity:LockoutDurationMinutes must be between 1 and 1440.");
        }

        if (options.MinPasswordLength is < 8 or > 64)
        {
            failures.Add("AuthSecurity:MinPasswordLength must be between 8 and 64.");
        }

        if (options.MaxPasswordLength is < 32 or > 256 || options.MaxPasswordLength < options.MinPasswordLength)
        {
            failures.Add("AuthSecurity:MaxPasswordLength must be between 32 and 256 and >= MinPasswordLength.");
        }

        if (options.MaxActiveRefreshTokensPerUser is < 1 or > 50)
        {
            failures.Add("AuthSecurity:MaxActiveRefreshTokensPerUser must be between 1 and 50.");
        }

        if (options.RegisterRateLimitPermits is < 1 or > 10_000 || options.RegisterRateLimitWindowMinutes is < 1 or > 1440)
        {
            failures.Add("AuthSecurity registration rate limit settings are out of range.");
        }

        if (options.LoginRateLimitPermits is < 1 or > 10_000 || options.LoginRateLimitWindowMinutes is < 1 or > 1440)
        {
            failures.Add("AuthSecurity login rate limit settings are out of range.");
        }

        if (options.OtpRateLimitPermits is < 1 or > 10_000 || options.OtpRateLimitWindowMinutes is < 1 or > 1440)
        {
            failures.Add("AuthSecurity OTP rate limit settings are out of range.");
        }

        if (options.RefreshRateLimitPermits is < 1 or > 10_000 || options.RefreshRateLimitWindowMinutes is < 1 or > 1440)
        {
            failures.Add("AuthSecurity refresh rate limit settings are out of range.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }

    private static bool IsValidDnsDomain(string? domain)
    {
        if (string.IsNullOrWhiteSpace(domain))
        {
            return false;
        }

        if (!string.Equals(domain, domain.Trim(), StringComparison.Ordinal) ||
            domain.Length > 253 ||
            domain.StartsWith('.') ||
            domain.EndsWith('.') ||
            !domain.Contains('.') ||
            Uri.CheckHostName(domain) != UriHostNameType.Dns)
        {
            return false;
        }

        var labels = domain.Split('.');
        if (labels.Length < 2)
        {
            return false;
        }

        foreach (var label in labels)
        {
            if (label.Length is < 1 or > 63 ||
                label[0] == '-' ||
                label[^1] == '-')
            {
                return false;
            }

            foreach (var ch in label)
            {
                if (!char.IsAsciiLetterOrDigit(ch) && ch != '-')
                {
                    return false;
                }
            }
        }

        // Top-level domain label must contain at least one ASCII letter (not all numeric).
        return labels[^1].Any(char.IsAsciiLetter);
    }
}
