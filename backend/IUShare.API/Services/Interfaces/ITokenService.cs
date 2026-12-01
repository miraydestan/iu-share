using IUShare.API.Models;

namespace IUShare.API.Services.Interfaces;

public sealed record GeneratedAccessToken(
    string Token,
    DateTime ExpiresAtUtc,
    string JwtId);

public sealed record GeneratedRefreshToken(
    string RawToken,
    string TokenHash,
    DateTime ExpiresAtUtc);

public interface ITokenService
{
    GeneratedAccessToken GenerateAccessToken(User user);

    GeneratedRefreshToken GenerateRefreshToken();

    string HashRefreshToken(string rawRefreshToken);

    string GenerateOtpCode(int length);

    string HashOtp(string purpose, Guid tokenId, Guid userId, string code);

    bool VerifyOtpHash(string purpose, Guid tokenId, Guid userId, string providedCode, string storedHash);
}
