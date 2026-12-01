using System.Net.Mail;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed class UniversityEmailValidator(
    IOptions<AuthSecurityOptions> securityOptions) : IUniversityEmailValidator
{
    public string Normalize(string? email) =>
        string.IsNullOrWhiteSpace(email)
            ? string.Empty
            : email.Trim().ToLowerInvariant();

    public UniversityEmailValidationResult ValidateSyntaxOnly(string? email)
    {
        var trimmed = string.IsNullOrWhiteSpace(email)
            ? string.Empty
            : email.Trim();

        if (string.IsNullOrEmpty(trimmed))
        {
            return new UniversityEmailValidationResult(false, null, "Email address is required.");
        }

        if (trimmed.Length > 256)
        {
            return new UniversityEmailValidationResult(false, null, "Email address must not exceed 256 characters.");
        }

        // Enforce strict ASCII on the original trimmed input BEFORE calling ToLowerInvariant() so
        // non-ASCII Unicode characters that fold to ASCII (e.g., Kelvin Sign U+212A 'K' -> 'k')
        // are rejected explicitly, guaranteeing exact parity with PostgreSQL lower(email).
        if (!trimmed.All(char.IsAscii))
        {
            return new UniversityEmailValidationResult(
                false,
                null,
                "Email address must contain only standard ASCII characters.");
        }

        var normalized = trimmed.ToLowerInvariant();

        if (normalized.Any(char.IsWhiteSpace) ||
            normalized.Any(char.IsControl) ||
            normalized.Contains('<') ||
            normalized.Contains('>'))
        {
            return new UniversityEmailValidationResult(false, null, "Email address format is invalid.");
        }

        var atIndex = normalized.IndexOf('@');
        if (atIndex <= 0 || atIndex != normalized.LastIndexOf('@') || atIndex == normalized.Length - 1)
        {
            return new UniversityEmailValidationResult(false, null, "Email address format is invalid.");
        }

        var localPart = normalized[..atIndex];
        var domainPart = normalized[(atIndex + 1)..];

        if (localPart.Length > 64 ||
            localPart.StartsWith('.') ||
            localPart.EndsWith('.') ||
            localPart.Contains("..", StringComparison.Ordinal) ||
            !localPart.All(IsAllowedAsciiLocalChar))
        {
            return new UniversityEmailValidationResult(false, null, "Email address format is invalid.");
        }

        if (!MailAddress.TryCreate(normalized, out var parsed) ||
            !string.Equals(parsed.Address, normalized, StringComparison.Ordinal) ||
            !string.IsNullOrEmpty(parsed.DisplayName) ||
            !IsValidAsciiDnsDomain(domainPart))
        {
            return new UniversityEmailValidationResult(false, null, "Email address format is invalid.");
        }

        return new UniversityEmailValidationResult(true, normalized, null);
    }

    public UniversityEmailValidationResult ValidateUniversityEmail(string? email)
    {
        var syntaxResult = ValidateSyntaxOnly(email);
        if (!syntaxResult.IsValid || syntaxResult.NormalizedEmail is null)
        {
            return syntaxResult;
        }

        var normalized = syntaxResult.NormalizedEmail;
        var atIndex = normalized.IndexOf('@');
        var localPart = normalized[..atIndex];
        var domainPart = normalized[(atIndex + 1)..];

        var options = securityOptions.Value;

        if (!options.AllowEmailSubaddressing && localPart.Contains('+'))
        {
            return new UniversityEmailValidationResult(
                false,
                null,
                "Email subaddressing ('+') is not permitted for university registration.");
        }

        var isAllowedDomain = options.AllowedEmailDomains.Any(allowed =>
            string.Equals(allowed.Trim(), domainPart, StringComparison.OrdinalIgnoreCase));

        if (!isAllowedDomain)
        {
            return new UniversityEmailValidationResult(
                false,
                null,
                "Only approved Istanbul University email domains are allowed.");
        }

        return new UniversityEmailValidationResult(true, normalized, null);
    }

    private static bool IsAllowedAsciiLocalChar(char ch) =>
        char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '%' or '+' or '-';

    private static bool IsValidAsciiDnsDomain(string domain)
    {
        if (domain.Length > 253 ||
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
            if (label.Length is < 1 or > 63 || label[0] == '-' || label[^1] == '-')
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

        return labels[^1].Any(char.IsAsciiLetter);
    }
}
