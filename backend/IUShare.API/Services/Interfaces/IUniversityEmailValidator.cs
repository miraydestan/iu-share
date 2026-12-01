namespace IUShare.API.Services.Interfaces;

public sealed record UniversityEmailValidationResult(
    bool IsValid,
    string? NormalizedEmail,
    string? ErrorMessage);

public interface IUniversityEmailValidator
{
    string Normalize(string? email);

    UniversityEmailValidationResult ValidateSyntaxOnly(string? email);

    UniversityEmailValidationResult ValidateUniversityEmail(string? email);
}
