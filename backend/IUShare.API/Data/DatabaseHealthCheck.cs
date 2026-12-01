using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace IUShare.API.Data;

public sealed class DatabaseHealthCheck(
    ApplicationDbContext dbContext,
    IConfiguration configuration,
    ILogger<DatabaseHealthCheck> logger) : IHealthCheck
{
    private static readonly TimeSpan CheckTimeout = TimeSpan.FromSeconds(5);

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            return HealthCheckResult.Unhealthy("Database connection is not configured.");
        }

        try
        {
            using var timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeoutCts.CancelAfter(CheckTimeout);

            var canConnect = await dbContext.Database.CanConnectAsync(timeoutCts.Token);

            return canConnect
                ? HealthCheckResult.Healthy("Database connection succeeded.")
                : HealthCheckResult.Unhealthy("Database connection failed.");
        }
        catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            logger.LogWarning("Database health check timed out after {TimeoutSeconds}s.", CheckTimeout.TotalSeconds);
            return HealthCheckResult.Unhealthy("Database connection timed out.");
        }
        catch (Exception ex)
        {
            logger.LogWarning("Database health check failed with {ExceptionType}.", ex.GetType().Name);
            return HealthCheckResult.Unhealthy("Database connection failed.");
        }
    }
}
