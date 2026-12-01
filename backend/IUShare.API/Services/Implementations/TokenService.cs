using System.Globalization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using IUShare.API.Models;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace IUShare.API.Services.Implementations;

public sealed class TokenService(
    IOptions<JwtOptions> jwtOptions,
    IOptions<AuthSecurityOptions> securityOptions,
    TimeProvider timeProvider) : ITokenService
{
    public const string EmailVerificationOtpPurpose = "email-verify";
    public const string PasswordResetOtpPurpose = "password-reset";
    public const string TokenVersionClaimType = "ver";
    public const string EmailVerifiedClaimType = "email_verified";

    private static readonly JwtSecurityTokenHandler TokenHandler = new()
    {
        MapInboundClaims = false
    };

    public GeneratedAccessToken GenerateAccessToken(User user)
    {
        var jwt = jwtOptions.Value;
        var nowOffset = timeProvider.GetUtcNow();
        var nowUtc = nowOffset.UtcDateTime;
        var expiresAtUtc = nowUtc.AddMinutes(jwt.AccessTokenExpirationMinutes);
        var jti = Guid.NewGuid().ToString("N");

        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new("role", user.Role.ToString()),
            new(EmailVerifiedClaimType, user.IsEmailVerified ? "true" : "false"),
            new(TokenVersionClaimType, user.TokenVersion.ToString(CultureInfo.InvariantCulture)),
            new(JwtRegisteredClaimNames.Jti, jti),
            new(JwtRegisteredClaimNames.Iat, nowOffset.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture), ClaimValueTypes.Integer64)
        };

        var signingKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey));
        var credentials = new SigningCredentials(signingKey, SecurityAlgorithms.HmacSha256);

        var descriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(claims),
            Issuer = jwt.Issuer,
            Audience = jwt.Audience,
            NotBefore = nowUtc,
            IssuedAt = nowUtc,
            Expires = expiresAtUtc,
            SigningCredentials = credentials
        };

        var token = TokenHandler.CreateEncodedJwt(descriptor);
        return new GeneratedAccessToken(token, expiresAtUtc, jti);
    }

    public GeneratedRefreshToken GenerateRefreshToken()
    {
        var jwt = jwtOptions.Value;
        var nowUtc = timeProvider.GetUtcNow().UtcDateTime;
        var expiresAtUtc = nowUtc.AddDays(jwt.RefreshTokenExpirationDays);

        // 64 cryptographically secure random bytes = 512 bits of entropy.
        Span<byte> rawBytes = stackalloc byte[64];
        RandomNumberGenerator.Fill(rawBytes);

        var rawToken = WebEncoders.Base64UrlEncode(rawBytes);
        var tokenHash = HashRefreshToken(rawToken);

        return new GeneratedRefreshToken(rawToken, tokenHash, expiresAtUtc);
    }

    public string HashRefreshToken(string rawRefreshToken)
    {
        var inputBytes = Encoding.UTF8.GetBytes(rawRefreshToken);
        var digest = SHA256.HashData(inputBytes);
        return Convert.ToHexStringLower(digest);
    }

    public string GenerateOtpCode(int length)
    {
        if (length is < 6 or > 8)
        {
            throw new ArgumentOutOfRangeException(nameof(length), "OTP length must be between 6 and 8 digits.");
        }

        var maxExclusive = 1;
        for (var i = 0; i < length; i++)
        {
            maxExclusive *= 10;
        }

        var value = RandomNumberGenerator.GetInt32(0, maxExclusive);
        return value.ToString($"D{length}", CultureInfo.InvariantCulture);
    }

    public string HashOtp(string purpose, Guid tokenId, Guid userId, string code)
    {
        var pepper = securityOptions.Value.OtpPepper;
        var keyBytes = Encoding.UTF8.GetBytes(pepper);
        var payload = $"{purpose}:{tokenId:N}:{userId:N}:{code}";
        var payloadBytes = Encoding.UTF8.GetBytes(payload);

        var digest = HMACSHA256.HashData(keyBytes, payloadBytes);
        return Convert.ToHexStringLower(digest);
    }

    public bool VerifyOtpHash(string purpose, Guid tokenId, Guid userId, string providedCode, string storedHash)
    {
        if (string.IsNullOrWhiteSpace(providedCode) || string.IsNullOrWhiteSpace(storedHash))
        {
            return false;
        }

        var expectedHex = HashOtp(purpose, tokenId, userId, providedCode);

        try
        {
            var expectedBytes = Convert.FromHexString(expectedHex);
            var storedBytes = Convert.FromHexString(storedHash);
            return CryptographicOperations.FixedTimeEquals(expectedBytes, storedBytes);
        }
        catch (FormatException)
        {
            return false;
        }
    }
}
