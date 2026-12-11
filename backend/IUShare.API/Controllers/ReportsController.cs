using IUShare.API.Authentication;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Reports;
using IUShare.API.Services.Interfaces;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace IUShare.API.Controllers;

[ApiController]
[Authorize]
[Route("api/reports")]
public sealed class ReportsController(IReportService reportService) : ControllerBase
{
    /// <summary>
    /// Submits a report against a user or a listing by the current authenticated user.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(ReportCreatedDto), StatusCodes.Status201Created)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status409Conflict)]
    public async Task<ActionResult<ReportCreatedDto>> Create(
        [FromBody] CreateReportRequest request,
        CancellationToken cancellationToken)
    {
        var created = await reportService.CreateReportAsync(request, cancellationToken);
        return StatusCode(StatusCodes.Status201Created, created);
    }

    /// <summary>
    /// Lists submitted reports for authorized administrators.
    /// </summary>
    [HttpGet("admin")]
    [Authorize(Policy = AuthorizationPolicies.AdminOnly)]
    [ProducesResponseType(typeof(PagedResponse<AdminReportDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    public async Task<ActionResult<PagedResponse<AdminReportDto>>> GetForAdmin(
        [FromQuery] AdminReportFilterQuery query,
        CancellationToken cancellationToken)
    {
        var result = await reportService.GetReportsForAdminAsync(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Updates the status of a report by an authorized administrator.
    /// </summary>
    [HttpPatch("admin/{id:guid}/status")]
    [Authorize(Policy = AuthorizationPolicies.AdminOnly)]
    [ProducesResponseType(typeof(AdminReportDto), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ValidationProblemDetails), StatusCodes.Status400BadRequest)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status403Forbidden)]
    [ProducesResponseType(typeof(ProblemDetails), StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AdminReportDto>> UpdateStatusForAdmin(
        Guid id,
        [FromBody] UpdateReportStatusRequest request,
        CancellationToken cancellationToken)
    {
        var updated = await reportService.UpdateReportStatusForAdminAsync(id, request, cancellationToken);
        return Ok(updated);
    }
}
