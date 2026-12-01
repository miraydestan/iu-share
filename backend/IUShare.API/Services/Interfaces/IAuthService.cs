using IUShare.API.DTOs.Auth;
using IUShare.API.DTOs.Users;

namespace IUShare.API.Services.Interfaces;

public interface IAuthService
{
    Task<RegisterResponseDto> RegisterAsync(
        RegisterRequest request,
        CancellationToken cancellationToken = default);

    Task<AuthMessageResponseDto> VerifyEmailAsync(
        VerifyEmailRequest request,
        CancellationToken cancellationToken = default);

    Task<AuthMessageResponseDto> ResendVerificationAsync(
        ResendVerificationRequest request,
        CancellationToken cancellationToken = default);

    Task<AuthTokenResponseDto> LoginAsync(
        LoginRequest request,
        CancellationToken cancellationToken = default);

    Task<AuthTokenResponseDto> RefreshAsync(
        RefreshTokenRequest request,
        CancellationToken cancellationToken = default);

    Task LogoutAsync(
        LogoutRequest request,
        CancellationToken cancellationToken = default);

    Task LogoutAllAsync(CancellationToken cancellationToken = default);

    Task<AuthMessageResponseDto> ForgotPasswordAsync(
        ForgotPasswordRequest request,
        CancellationToken cancellationToken = default);

    Task<AuthMessageResponseDto> ResetPasswordAsync(
        ResetPasswordRequest request,
        CancellationToken cancellationToken = default);

    Task<UserProfileDto> GetCurrentUserAsync(CancellationToken cancellationToken = default);
}
