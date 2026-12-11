using IUShare.API.DTOs.Users;

namespace IUShare.API.DTOs.Auth;

public sealed record RegisterRequest(
    string FullName,
    string Email,
    string Password,
    string? Faculty = null,
    string? Department = null,
    string? Grade = null,
    string? AcceptedTermsVersion = null,
    string? BirthDate = null);

public sealed record RegisterResponseDto(
    Guid UserId,
    string Email,
    string FullName,
    bool IsEmailVerified,
    DateTime VerificationCodeExpiresAtUtc,
    string Message);

public sealed record VerifyEmailRequest(
    string Email,
    string Code);

public sealed record ResendVerificationRequest(
    string Email);

public sealed record LoginRequest(
    string Email,
    string Password,
    string? DeviceName = null);

public sealed record RefreshTokenRequest(
    string RefreshToken,
    string? DeviceName = null);

public sealed record LogoutRequest(
    string RefreshToken);

public sealed record ForgotPasswordRequest(
    string Email);

public sealed record ResetPasswordRequest(
    string Email,
    string Code,
    string NewPassword);

public sealed record AuthMessageResponseDto(
    string Message);

public sealed record AuthTokenResponseDto(
    string AccessToken,
    DateTime AccessTokenExpiresAtUtc,
    string RefreshToken,
    DateTime RefreshTokenExpiresAtUtc,
    string TokenType,
    UserProfileDto User);
