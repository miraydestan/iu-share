using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.SignalR;

namespace IUShare.API.Authentication;

/// <summary>
/// Resolves SignalR user identifiers from the JWT "sub" claim (with ClaimTypes.NameIdentifier fallback)
/// so Clients.User(userId) works consistently when JwtBearerOptions.MapInboundClaims is false.
/// </summary>
public sealed class SubClaimUserIdProvider : IUserIdProvider
{
    public string? GetUserId(HubConnectionContext connection) =>
        connection.User?.FindFirstValue(JwtRegisteredClaimNames.Sub) ??
        connection.User?.FindFirstValue(ClaimTypes.NameIdentifier);
}
