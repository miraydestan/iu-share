using IUShare.API.DTOs;
using IUShare.API.Extensions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace IUShare.API.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/health")]
public class HealthController(
    IHostEnvironment environment,
    HealthCheckService healthCheckService) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(HealthResponseDto), StatusCodes.Status200OK)]
    public ActionResult<HealthResponseDto> Get()
    {
        var response = new HealthResponseDto(
            Status: "Healthy",
            Service: "IUShare.API",
            Environment: environment.EnvironmentName,
            TimestampUtc: DateTime.UtcNow);

        return Ok(response);
    }

    [HttpGet("db")]
    [ProducesResponseType(typeof(DatabaseHealthResponseDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(DatabaseHealthResponseDto), StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<DatabaseHealthResponseDto>> GetDatabaseHealth(
        CancellationToken cancellationToken)
    {
        var report = await healthCheckService.CheckHealthAsync(
            check => check.Tags.Contains(ServiceCollectionExtensions.DatabaseHealthCheckTag),
            cancellationToken);

        var isHealthy = report.Status == HealthStatus.Healthy;
        var entry = report.Entries.GetValueOrDefault(ServiceCollectionExtensions.DatabaseHealthCheckName);

        var safeMessage = !string.IsNullOrWhiteSpace(entry.Description)
            ? entry.Description
            : isHealthy
                ? "Database connection succeeded."
                : "Database connection failed.";

        var response = new DatabaseHealthResponseDto(
            Status: report.Status.ToString(),
            Service: "IUShare.API",
            Database: entry.Status.ToString(),
            Message: safeMessage,
            TimestampUtc: DateTime.UtcNow);

        return isHealthy
            ? Ok(response)
            : StatusCode(StatusCodes.Status503ServiceUnavailable, response);
    }
}
