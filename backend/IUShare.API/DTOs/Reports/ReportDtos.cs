using IUShare.API.DTOs.Common;
using IUShare.API.Models.Enums;

namespace IUShare.API.DTOs.Reports;

public sealed record CreateReportRequest(
    ReportTargetType TargetType,
    Guid TargetId,
    ReportReason Reason,
    string? Description = null);

public sealed record ReportCreatedDto(
    Guid Id,
    ReportTargetType TargetType,
    Guid TargetId,
    ReportReason Reason,
    ReportStatus Status,
    DateTime CreatedAtUtc);

public sealed record AdminReportDto(
    Guid Id,
    Guid ReporterUserId,
    string ReporterName,
    ReportTargetType TargetType,
    Guid TargetId,
    ReportReason Reason,
    string? Description,
    ReportStatus Status,
    Guid? ReviewedByUserId,
    DateTime? ReviewedAtUtc,
    string? ResolutionNote,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc);

public sealed record AdminReportFilterQuery(
    ReportStatus? Status = null,
    ReportTargetType? TargetType = null,
    int Page = 1,
    int PageSize = 20)
{
    public PaginationQuery ToPagination() => new() { Page = Page, PageSize = PageSize };
}

public sealed record UpdateReportStatusRequest(
    ReportStatus Status,
    string? ResolutionNote = null);
