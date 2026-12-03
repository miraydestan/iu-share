namespace IUShare.API.Services.Interfaces;

/// <summary>
/// Per-user rate limiter for SignalR Hub invocations that run over persistent WebSocket frames
/// independently of ASP.NET Core HTTP endpoint rate-limiting middleware.
/// </summary>
public interface ISignalRRateLimiter
{
    bool TryAcquireSendMessage(Guid userId);
}
