using IUShare.API.Data;
using IUShare.API.DTOs.Common;
using IUShare.API.DTOs.Reports;
using IUShare.API.Exceptions;
using IUShare.API.Models;
using IUShare.API.Models.Enums;
using IUShare.API.Services.Interfaces;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace IUShare.API.Services.Implementations;

public sealed class ReportService(
    ApplicationDbContext dbContext,
    ICurrentUserContext currentUserContext,
    TimeProvider? timeProvider = null) : IReportService
{
    private const int MaxDescriptionLength = 1000;
    private const int MaxResolutionNoteLength = 500;
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    private static readonly HashSet<ReportReason> UserReasons =
    [
        ReportReason.Harassment,
        ReportReason.Spam,
        ReportReason.Fraud,
        ReportReason.InappropriateBehavior,
        ReportReason.Other
    ];

    private static readonly HashSet<ReportReason> ListingReasons =
    [
        ReportReason.MisleadingInfo,
        ReportReason.ProhibitedItem,
        ReportReason.FakeListingOrFraud,
        ReportReason.SpamOrDuplicate,
        ReportReason.InappropriateMediaOrText,
        ReportReason.Other
    ];

    public async Task<ReportCreatedDto> CreateReportAsync(
        CreateReportRequest request,
        CancellationToken cancellationToken = default)
    {
        var currentUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);
        ValidateCreateRequest(request);

        if (request.TargetType == ReportTargetType.User)
        {
            if (request.TargetId == currentUserId)
            {
                throw new ValidationException("targetId", "Kendinizi şikâyet edemezsiniz.");
            }

            var targetUserExists = await dbContext.Users
                .AsNoTracking()
                .AnyAsync(
                    u => u.Id == request.TargetId && u.IsActive && u.DeletedAtUtc == null,
                    cancellationToken);

            if (!targetUserExists)
            {
                throw new NotFoundException("Şikâyet edilmek istenen kullanıcı bulunamadı.");
            }
        }
        else if (request.TargetType == ReportTargetType.Listing)
        {
            var listing = await dbContext.Listings
                .AsNoTracking()
                .Where(l => l.Id == request.TargetId && !l.IsDeleted)
                .Select(l => new
                {
                    l.Id,
                    l.OwnerId,
                    OwnerIsActive = l.Owner.IsActive && l.Owner.DeletedAtUtc == null
                })
                .FirstOrDefaultAsync(cancellationToken);

            if (listing is null || !listing.OwnerIsActive)
            {
                throw new NotFoundException("Şikâyet edilmek istenen ilan bulunamadı veya silinmiş.");
            }

            if (listing.OwnerId == currentUserId)
            {
                throw new ValidationException("targetId", "Kendi ilanınızı şikâyet edemezsiniz.");
            }
        }

        var duplicateExists = await dbContext.ContentReports
            .AsNoTracking()
            .AnyAsync(
                r => r.ReporterUserId == currentUserId &&
                     r.TargetType == request.TargetType &&
                     r.TargetId == request.TargetId,
                cancellationToken);

        if (duplicateExists)
        {
            throw new ConflictException("Bu hedef için zaten bir şikâyetiniz bulunuyor.");
        }

        var utcNow = _timeProvider.GetUtcNow().UtcDateTime;
        var report = new ContentReport
        {
            Id = Guid.CreateVersion7(),
            ReporterUserId = currentUserId,
            TargetType = request.TargetType,
            TargetId = request.TargetId,
            Reason = request.Reason,
            Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
            Status = ReportStatus.Pending,
            CreatedAtUtc = utcNow,
            UpdatedAtUtc = utcNow
        };

        dbContext.ContentReports.Add(report);

        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            dbContext.Entry(report).State = EntityState.Detached;
            throw new ConflictException("Bu hedef için zaten bir şikâyetiniz bulunuyor.");
        }

        return new ReportCreatedDto(
            report.Id,
            report.TargetType,
            report.TargetId,
            report.Reason,
            report.Status,
            report.CreatedAtUtc);
    }

    public async Task<PagedResponse<AdminReportDto>> GetReportsForAdminAsync(
        AdminReportFilterQuery query,
        CancellationToken cancellationToken = default)
    {
        var (page, pageSize) = query.ToPagination().Normalize();

        var baseQuery = dbContext.ContentReports.AsNoTracking();

        if (query.Status.HasValue)
        {
            baseQuery = baseQuery.Where(r => r.Status == query.Status.Value);
        }

        if (query.TargetType.HasValue)
        {
            baseQuery = baseQuery.Where(r => r.TargetType == query.TargetType.Value);
        }

        var totalCount = await baseQuery.CountAsync(cancellationToken);

        var items = await baseQuery
            .OrderByDescending(r => r.CreatedAtUtc)
            .ThenByDescending(r => r.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(r => new AdminReportDto(
                r.Id,
                r.ReporterUserId,
                r.ReporterUser.FullName,
                r.TargetType,
                r.TargetId,
                r.Reason,
                r.Description,
                r.Status,
                r.ReviewedByUserId,
                r.ReviewedAtUtc,
                r.ResolutionNote,
                r.CreatedAtUtc,
                r.UpdatedAtUtc))
            .ToListAsync(cancellationToken);

        return PagedResponse<AdminReportDto>.Create(items, page, pageSize, totalCount);
    }

    public async Task<AdminReportDto> UpdateReportStatusForAdminAsync(
        Guid reportId,
        UpdateReportStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        var adminUserId = await currentUserContext.GetRequiredUserIdAsync(cancellationToken);

        if (!Enum.IsDefined(request.Status))
        {
            throw new ValidationException("status", "Geçersiz şikâyet durumu.");
        }

        if (!string.IsNullOrWhiteSpace(request.ResolutionNote) &&
            request.ResolutionNote.Trim().Length > MaxResolutionNoteLength)
        {
            throw new ValidationException(
                "resolutionNote",
                $"Çözüm notu en fazla {MaxResolutionNoteLength} karakter olabilir.");
        }

        var report = await dbContext.ContentReports
            .Include(r => r.ReporterUser)
            .FirstOrDefaultAsync(r => r.Id == reportId, cancellationToken)
            ?? throw new NotFoundException("Şikâyet kaydı bulunamadı.");

        var utcNow = _timeProvider.GetUtcNow().UtcDateTime;
        report.Status = request.Status;
        report.ReviewedByUserId = adminUserId;
        report.ReviewedAtUtc = utcNow;
        report.ResolutionNote = string.IsNullOrWhiteSpace(request.ResolutionNote)
            ? null
            : request.ResolutionNote.Trim();
        report.UpdatedAtUtc = utcNow;

        await dbContext.SaveChangesAsync(cancellationToken);

        return new AdminReportDto(
            report.Id,
            report.ReporterUserId,
            report.ReporterUser.FullName,
            report.TargetType,
            report.TargetId,
            report.Reason,
            report.Description,
            report.Status,
            report.ReviewedByUserId,
            report.ReviewedAtUtc,
            report.ResolutionNote,
            report.CreatedAtUtc,
            report.UpdatedAtUtc);
    }

    private static void ValidateCreateRequest(CreateReportRequest request)
    {
        var errors = new Dictionary<string, List<string>>();

        if (!Enum.IsDefined(request.TargetType))
        {
            AddError(errors, "targetType", "Geçersiz şikâyet hedef türü.");
        }

        if (request.TargetId == Guid.Empty)
        {
            AddError(errors, "targetId", "Geçerli bir hedef kimliği gereklidir.");
        }

        if (!Enum.IsDefined(request.Reason))
        {
            AddError(errors, "reason", "Geçerli bir şikâyet nedeni seçilmelidir.");
        }
        else if (request.TargetType == ReportTargetType.User && !UserReasons.Contains(request.Reason))
        {
            AddError(errors, "reason", "Seçilen neden kullanıcı şikâyeti için geçerli değil.");
        }
        else if (request.TargetType == ReportTargetType.Listing && !ListingReasons.Contains(request.Reason))
        {
            AddError(errors, "reason", "Seçilen neden ilan şikâyeti için geçerli değil.");
        }

        if (!string.IsNullOrWhiteSpace(request.Description) &&
            request.Description.Trim().Length > MaxDescriptionLength)
        {
            AddError(errors, "description", $"Açıklama en fazla {MaxDescriptionLength} karakter olabilir.");
        }

        if (errors.Count > 0)
        {
            throw new ValidationException(errors.ToDictionary(kvp => kvp.Key, kvp => kvp.Value.ToArray()));
        }
    }

    private static void AddError(Dictionary<string, List<string>> errors, string key, string message)
    {
        if (!errors.TryGetValue(key, out var list))
        {
            list = [];
            errors[key] = list;
        }
        list.Add(message);
    }
}
