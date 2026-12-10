using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class MediaDeletionOutboxItemConfiguration : IEntityTypeConfiguration<MediaDeletionOutboxItem>
{
    public void Configure(EntityTypeBuilder<MediaDeletionOutboxItem> builder)
    {
        builder.ToTable("media_deletion_outbox", table =>
        {
            table.HasCheckConstraint(
                "ck_media_deletion_outbox_attempt_count_non_negative",
                "attempt_count >= 0");
            table.HasCheckConstraint(
                "ck_media_deletion_outbox_max_attempts_positive",
                "max_attempts >= 1");
        });

        builder.HasKey(m => m.Id).HasName("pk_media_deletion_outbox");
        builder.Property(m => m.Id).HasColumnName("id").ValueGeneratedNever();

        builder.Property(m => m.StorageKey)
            .HasColumnName("storage_key")
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(m => m.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(m => m.AttemptCount)
            .HasColumnName("attempt_count")
            .HasDefaultValue(0)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(m => m.MaxAttempts)
            .HasColumnName("max_attempts")
            .HasDefaultValue(6)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(m => m.NextAttemptAtUtc)
            .HasColumnName("next_attempt_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(m => m.LastError)
            .HasColumnName("last_error")
            .HasMaxLength(500);

        builder.Property(m => m.CompletedAtUtc)
            .HasColumnName("completed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(m => m.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasIndex(m => new { m.Status, m.NextAttemptAtUtc })
            .HasDatabaseName("ix_media_deletion_outbox_status_next_attempt");

        builder.HasIndex(m => m.StorageKey)
            .IsUnique()
            .HasFilter("status = 'Pending'")
            .HasDatabaseName("uq_media_deletion_outbox_pending_storage_key");
    }
}
