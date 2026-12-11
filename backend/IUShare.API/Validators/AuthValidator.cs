using System.Globalization;
using IUShare.API.DTOs.Auth;
using IUShare.API.Exceptions;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;

namespace IUShare.API.Validators;

public static class AuthValidator
{
    private static readonly DateOnly MinimumAllowedBirthDate = new(1900, 1, 1);

    public static (string NormalizedEmail, DateOnly BirthDate) ValidateRegisterRequest(
        RegisterRequest request,
        IUniversityEmailValidator emailValidator,
        AuthSecurityOptions options,
        DateOnly? todayUtc = null)
    {
        var errors = new Dictionary<string, List<string>>();
        var today = todayUtc ?? DateOnly.FromDateTime(DateTime.UtcNow);

        if (string.IsNullOrWhiteSpace(request.FullName))
        {
            AddError(errors, "fullName", "FullName is required.");
        }
        else if (request.FullName.Trim().Length is < 2 or > 120)
        {
            AddError(errors, "fullName", "FullName must be between 2 and 120 characters.");
        }

        var birthDate = ValidateBirthDate(request.BirthDate, today, errors);

        var emailResult = emailValidator.ValidateUniversityEmail(request.Email);
        if (!emailResult.IsValid)
        {
            AddError(errors, "email", emailResult.ErrorMessage ?? "Email address is invalid.");
        }

        ValidatePassword(request.Password, emailResult.NormalizedEmail, options, errors, "password");

        if (!string.IsNullOrWhiteSpace(request.Faculty) && request.Faculty.Trim().Length > 150)
        {
            AddError(errors, "faculty", "Faculty must not exceed 150 characters.");
        }

        if (!string.IsNullOrWhiteSpace(request.Department) && request.Department.Trim().Length > 150)
        {
            AddError(errors, "department", "Department must not exceed 150 characters.");
        }

        if (!string.IsNullOrWhiteSpace(request.Grade) && request.Grade.Trim().Length > 50)
        {
            AddError(errors, "grade", "Grade must not exceed 50 characters.");
        }

        var activeTermsVersion = (options.ActiveTermsVersion ?? string.Empty).Trim();
        var acceptedTermsVersion = (request.AcceptedTermsVersion ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(acceptedTermsVersion))
        {
            AddError(errors, "acceptedTermsVersion", "Kullanım Koşulları onayı zorunludur.");
        }
        else if (!string.Equals(acceptedTermsVersion, activeTermsVersion, StringComparison.Ordinal))
        {
            AddError(errors, "acceptedTermsVersion", "Geçersiz Kullanım Koşulları sürümü.");
        }

        ThrowIfAny(errors);
        return (emailResult.NormalizedEmail!, birthDate!.Value);
    }

    public static bool IsAtLeast18(DateOnly birthDate, DateOnly today)
    {
        var age = today.Year - birthDate.Year;
        if (birthDate > today.AddYears(-age))
        {
            age--;
        }

        return age >= 18;
    }

    private static DateOnly? ValidateBirthDate(
        string? rawBirthDate,
        DateOnly today,
        Dictionary<string, List<string>> errors)
    {
        var trimmed = (rawBirthDate ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(trimmed))
        {
            AddError(errors, "birthDate", "Doğum tarihi zorunludur.");
            return null;
        }

        if (!DateOnly.TryParseExact(
                trimmed,
                "yyyy-MM-dd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var birthDate))
        {
            AddError(errors, "birthDate", "Geçerli bir doğum tarihi girin (YYYY-AA-GG).");
            return null;
        }

        if (birthDate > today)
        {
            AddError(errors, "birthDate", "Doğum tarihi gelecekte bir tarih olamaz.");
            return null;
        }

        if (birthDate < MinimumAllowedBirthDate)
        {
            AddError(errors, "birthDate", "Geçerli bir doğum tarihi girin.");
            return null;
        }

        if (!IsAtLeast18(birthDate, today))
        {
            AddError(errors, "birthDate", "Vefalaş'a yalnızca 18 yaşını doldurmuş kişiler üye olabilir.");
            return null;
        }

        return birthDate;
    }

    public static (string NormalizedEmail, string NormalizedCode) ValidateVerifyEmailRequest(
        VerifyEmailRequest request,
        IUniversityEmailValidator emailValidator,
        AuthSecurityOptions options)
    {
        var errors = new Dictionary<string, List<string>>();

        var emailResult = emailValidator.ValidateSyntaxOnly(request.Email);
        if (!emailResult.IsValid)
        {
            AddError(errors, "email", emailResult.ErrorMessage ?? "Email address is invalid.");
        }

        var code = (request.Code ?? string.Empty).Trim();
        if (code.Length != options.EmailVerificationCodeLength || !code.All(char.IsAsciiDigit))
        {
            AddError(errors, "code", $"Verification code must be a {options.EmailVerificationCodeLength}-digit numeric code.");
        }

        ThrowIfAny(errors);
        return (emailResult.NormalizedEmail!, code);
    }

    public static string ValidateEmailOnlyRequest(
        string? email,
        IUniversityEmailValidator emailValidator)
    {
        var emailResult = emailValidator.ValidateSyntaxOnly(email);
        if (!emailResult.IsValid)
        {
            throw new ValidationException("email", emailResult.ErrorMessage ?? "Email address is invalid.");
        }

        return emailResult.NormalizedEmail!;
    }

    public static string ValidateLoginRequest(
        LoginRequest request,
        IUniversityEmailValidator emailValidator,
        AuthSecurityOptions options)
    {
        var errors = new Dictionary<string, List<string>>();

        var emailResult = emailValidator.ValidateSyntaxOnly(request.Email);
        if (!emailResult.IsValid)
        {
            AddError(errors, "email", emailResult.ErrorMessage ?? "Email address is invalid.");
        }

        if (string.IsNullOrEmpty(request.Password) || request.Password.Length > options.MaxPasswordLength)
        {
            AddError(errors, "password", "Password is required.");
        }

        if (!string.IsNullOrWhiteSpace(request.DeviceName) && request.DeviceName.Trim().Length > 120)
        {
            AddError(errors, "deviceName", "DeviceName must not exceed 120 characters.");
        }

        ThrowIfAny(errors);
        return emailResult.NormalizedEmail!;
    }

    public static string ValidateRefreshTokenRequest(RefreshTokenRequest request)
    {
        var errors = new Dictionary<string, List<string>>();

        var rawToken = (request.RefreshToken ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(rawToken) || rawToken.Length > 512)
        {
            AddError(errors, "refreshToken", "RefreshToken is required.");
        }

        if (!string.IsNullOrWhiteSpace(request.DeviceName) && request.DeviceName.Trim().Length > 120)
        {
            AddError(errors, "deviceName", "DeviceName must not exceed 120 characters.");
        }

        ThrowIfAny(errors);
        return rawToken;
    }

    public static string ValidateLogoutRequest(LogoutRequest request)
    {
        var rawToken = (request.RefreshToken ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(rawToken) || rawToken.Length > 512)
        {
            throw new ValidationException("refreshToken", "RefreshToken is required.");
        }

        return rawToken;
    }

    public static (string NormalizedEmail, string NormalizedCode) ValidateResetPasswordRequest(
        ResetPasswordRequest request,
        IUniversityEmailValidator emailValidator,
        AuthSecurityOptions options)
    {
        var errors = new Dictionary<string, List<string>>();

        var emailResult = emailValidator.ValidateSyntaxOnly(request.Email);
        if (!emailResult.IsValid)
        {
            AddError(errors, "email", emailResult.ErrorMessage ?? "Email address is invalid.");
        }

        var code = (request.Code ?? string.Empty).Trim();
        if (code.Length != options.EmailVerificationCodeLength || !code.All(char.IsAsciiDigit))
        {
            AddError(errors, "code", $"Reset code must be a {options.EmailVerificationCodeLength}-digit numeric code.");
        }

        ValidatePassword(request.NewPassword, emailResult.NormalizedEmail, options, errors, "newPassword");

        ThrowIfAny(errors);
        return (emailResult.NormalizedEmail!, code);
    }

    public static void ValidatePassword(
        string? password,
        string? normalizedEmail,
        AuthSecurityOptions options,
        Dictionary<string, List<string>> errors,
        string fieldName)
    {
        if (string.IsNullOrEmpty(password))
        {
            AddError(errors, fieldName, "Password is required.");
            return;
        }

        if (password.Length < options.MinPasswordLength || password.Length > options.MaxPasswordLength)
        {
            AddError(
                errors,
                fieldName,
                $"Password must be between {options.MinPasswordLength} and {options.MaxPasswordLength} characters.");
        }

        if (!password.Any(char.IsUpper))
        {
            AddError(errors, fieldName, "Password must contain at least one uppercase letter.");
        }

        if (!password.Any(char.IsLower))
        {
            AddError(errors, fieldName, "Password must contain at least one lowercase letter.");
        }

        if (!password.Any(char.IsDigit))
        {
            AddError(errors, fieldName, "Password must contain at least one digit.");
        }

        if (!password.Any(ch => !char.IsLetterOrDigit(ch)))
        {
            AddError(errors, fieldName, "Password must contain at least one special character.");
        }

        if (!string.IsNullOrEmpty(normalizedEmail))
        {
            if (string.Equals(password, normalizedEmail, StringComparison.OrdinalIgnoreCase))
            {
                AddError(errors, fieldName, "Password must not match your email address.");
            }
            else
            {
                var atIndex = normalizedEmail.IndexOf('@');
                var localPart = atIndex > 0 ? normalizedEmail[..atIndex] : string.Empty;
                if (localPart.Length >= 4 &&
                    password.Contains(localPart, StringComparison.OrdinalIgnoreCase))
                {
                    AddError(errors, fieldName, "Password must not contain your email username.");
                }
            }
        }
    }

    private static void AddError(Dictionary<string, List<string>> errors, string key, string message)
    {
        if (!errors.TryGetValue(key, out var list))
        {
            list = [];
            errors[key] = list;
        }

        list.Add(message);
    }

    private static void ThrowIfAny(Dictionary<string, List<string>> errors)
    {
        if (errors.Count > 0)
        {
            throw new ValidationException(errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value.ToArray()));
        }
    }
}
