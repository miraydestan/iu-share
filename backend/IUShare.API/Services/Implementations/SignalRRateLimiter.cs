using System.Threading.RateLimiting;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed class SignalRRateLimiter : ISignalRRateLimiter, IDisposable
{
    private readonly PartitionedRateLimiter<Guid> _sendMessageLimiter;

    public SignalRRateLimiter(IOptions<SignalRRateLimitOptions> options)
    {
        var permitLimit = options.Value.SendMessagePermitLimit;
        var window = TimeSpan.FromSeconds(options.Value.SendMessageWindowSeconds);

        _sendMessageLimiter = PartitionedRateLimiter.Create<Guid, Guid>(userId =>
            RateLimitPartition.GetFixedWindowLimiter(
                userId,
                _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = permitLimit,
                    Window = window,
                    QueueLimit = 0,
                    AutoReplenishment = true
                }));
    }

    public bool TryAcquireSendMessage(Guid userId)
    {
        if (userId == Guid.Empty)
        {
            return false;
        }

        using var lease = _sendMessageLimiter.AttemptAcquire(userId, permitCount: 1);
        return lease.IsAcquired;
    }

    public void Dispose()
    {
        _sendMessageLimiter.Dispose();
    }
}
