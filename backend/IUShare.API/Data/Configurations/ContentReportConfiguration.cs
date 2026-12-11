using IUShare.API.Models;
using IUShare.API.Models.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class ContentReportConfiguration : IEntityTypeConfiguration<ContentReport>
{
    public void Configure(EntityTypeBuilder<ContentReport> builder)
    {
        builder.ToTable("content_reports");

        builder.HasKey(x => x.Id)
            .HasName("pk_content_reports");

        builder.Property(x => x.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(x => x.ReporterUserId)
            .HasColumnName("reporter_user_id")
            .IsRequired();

        builder.Property(x => x.TargetType)
            .HasColumnName("target_type")
            .HasConversion<string>()
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(x => x.TargetId)
            .HasColumnName("target_id")
            .IsRequired();

        builder.Property(x => x.Reason)
            .HasColumnName("reason")
            .HasConversion<string>()
            .HasMaxLength(48)
            .IsRequired();

        builder.Property(x => x.Description)
            .HasColumnName("description")
            .HasMaxLength(1000);

        builder.Property(x => x.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(32)
            .HasDefaultValue(ReportStatus.Pending)
            .IsRequired();

        builder.Property(x => x.ReviewedByUserId)
            .HasColumnName("reviewed_by_user_id");

        builder.Property(x => x.ReviewedAtUtc)
            .HasColumnName("reviewed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(x => x.ResolutionNote)
            .HasColumnName("resolution_note")
            .HasMaxLength(500);

        builder.Property(x => x.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(x => x.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(x => x.ReporterUser)
            .WithMany()
            .HasForeignKey(x => x.ReporterUserId)
            .HasConstraintName("fk_content_reports_users_reporter_user_id")
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(x => new { x.ReporterUserId, x.TargetType, x.TargetId })
            .IsUnique()
            .HasDatabaseName("uq_content_reports_reporter_target");

        builder.HasIndex(x => new { x.Status, x.CreatedAtUtc })
            .HasDatabaseName("ix_content_reports_status_created_at_utc");
    }
}
