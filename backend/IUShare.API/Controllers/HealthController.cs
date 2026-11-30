using IUShare.API.DTOs;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Route("api/health")]
public class HealthController(IHostEnvironment environment) : ControllerBase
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
}
