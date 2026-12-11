using IUShare.API.Models.Enums;

namespace IUShare.API.Models;

public class ContentReport
{
    public Guid Id { get; set; }

    public Guid ReporterUserId { get; set; }

    public ReportTargetType TargetType { get; set; }

    public Guid TargetId { get; set; }

    public ReportReason Reason { get; set; }

    public string? Description { get; set; }

    public ReportStatus Status { get; set; } = ReportStatus.Pending;

    public Guid? ReviewedByUserId { get; set; }

    public DateTime? ReviewedAtUtc { get; set; }

    public string? ResolutionNote { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }

    public User ReporterUser { get; set; } = null!;
}
