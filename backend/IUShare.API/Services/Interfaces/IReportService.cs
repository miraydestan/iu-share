using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Reports;

namespace IUShare.API.Services.Interfaces;

public interface IReportService
{
    Task<ReportCreatedDto> CreateReportAsync(
        CreateReportRequest request,
        CancellationToken cancellationToken = default);

    Task<PagedResponse<AdminReportDto>> GetReportsForAdminAsync(
        AdminReportFilterQuery query,
        CancellationToken cancellationToken = default);

    Task<AdminReportDto> UpdateReportStatusForAdminAsync(
        Guid reportId,
        UpdateReportStatusRequest request,
        CancellationToken cancellationToken = default);
}
