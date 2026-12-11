using IUShare.API.Options;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Periodically purges expired, consumed, or revoked OTP token records without touching active tokens.
/// </summary>
public sealed class OtpCleanupWorker(
    OtpCleanupProcessor cleanupProcessor,
    IOptions<AuthSecurityOptions> securityOptions,
    ILogger<OtpCleanupWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var cfg = securityOptions.Value;
        if (!cfg.OtpCleanupEnabled)
        {
            logger.LogInformation("OTP cleanup worker is disabled (AuthSecurity:OtpCleanupEnabled=false).");
            return;
        }

        var interval = TimeSpan.FromMinutes(Math.Max(1, cfg.OtpCleanupIntervalMinutes));

        // Let the host finish startup (migrations, Kestrel) before the first database round-trip.
        await Task.Yield();

        using var timer = new PeriodicTimer(interval);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await cleanupProcessor.PurgeAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "OTP cleanup worker iteration failed.");
            }

            try
            {
                if (!await timer.WaitForNextTickAsync(stoppingToken))
                {
                    break;
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }
}
