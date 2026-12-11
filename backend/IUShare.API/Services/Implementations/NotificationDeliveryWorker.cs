using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Long-running loop that drives broadcast fan-out, durable push delivery, receipt checks and retention.
/// All state lives in PostgreSQL, so restarting the process loses nothing: pending work is simply resumed.
/// </summary>
public sealed class NotificationDeliveryWorker(
    NotificationFanoutProcessor fanoutProcessor,
    PushOutboxProcessor outboxProcessor,
    MediaDeletionProcessor mediaDeletionProcessor,
    INotificationWorkSignal workSignal,
    TimeProvider timeProvider,
    IOptions<NotificationDeliveryOptions> deliveryOptions,
    IOptions<ExpoPushOptions> expoOptions,
    ILogger<NotificationDeliveryWorker> logger) : BackgroundService
{
    private static readonly TimeSpan PurgeInterval = TimeSpan.FromHours(1);

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var cfg = deliveryOptions.Value;
        if (!cfg.WorkerEnabled)
        {
            logger.LogInformation("Notification delivery worker is disabled (NotificationDelivery:WorkerEnabled=false).");
            return;
        }

        var pollInterval = TimeSpan.FromSeconds(cfg.PollIntervalSeconds);
        var nextPurgeAt = timeProvider.GetUtcNow();

        // Let the host finish startup (migrations, Kestrel) before the first database round-trip.
        await Task.Yield();

        while (!stoppingToken.IsCancellationRequested)
        {
            var didWork = false;

            try
            {
                didWork |= await fanoutProcessor.ProcessNextBatchAsync(stoppingToken);

                if (expoOptions.Value.Enabled)
                {
                    didWork |= await outboxProcessor.ProcessBatchAsync(stoppingToken) > 0;
                    didWork |= await outboxProcessor.ProcessReceiptsAsync(stoppingToken) > 0;
                }

                didWork |= await mediaDeletionProcessor.ProcessDueBatchAsync(stoppingToken) > 0;

                if (timeProvider.GetUtcNow() >= nextPurgeAt)
                {
                    await outboxProcessor.PurgeAsync(stoppingToken);
                    await mediaDeletionProcessor.PurgeCompletedAsync(stoppingToken);
                    nextPurgeAt = timeProvider.GetUtcNow().Add(PurgeInterval);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Notification delivery worker iteration failed.");
                didWork = false;
            }

            if (didWork)
            {
                continue;
            }

            try
            {
                await workSignal.WaitAsync(pollInterval, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }
}
