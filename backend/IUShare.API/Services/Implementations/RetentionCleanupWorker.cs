using IUShare.API.Options;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Periodically runs retention cleanup / DryRun auditing according to RetentionOptions.
/// </summary>
public sealed class RetentionCleanupWorker(
    RetentionCleanupProcessor cleanupProcessor,
    IOptions<RetentionOptions> retentionOptions,
    ILogger<RetentionCleanupWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var cfg = retentionOptions.Value;
        if (!cfg.WorkerEnabled)
        {
            logger.LogInformation("Retention cleanup worker is disabled (Retention:WorkerEnabled=false).");
            return;
        }

        var interval = TimeSpan.FromMinutes(Math.Max(1, cfg.IntervalMinutes));

        // Let the host finish startup (migrations, Kestrel) before the first database round-trip.
        await Task.Yield();

        using var timer = new PeriodicTimer(interval);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await cleanupProcessor.PurgeEligibleDataAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Retention cleanup worker iteration failed.");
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
