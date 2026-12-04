using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class PushOutboxMessageConfiguration : IEntityTypeConfiguration<PushOutboxMessage>
{
    public void Configure(EntityTypeBuilder<PushOutboxMessage> builder)
    {
        builder.ToTable("push_outbox", table =>
        {
            table.HasCheckConstraint("ck_push_outbox_attempt_count_non_negative", "attempt_count >= 0");
        });

        builder.HasKey(m => m.Id).HasName("pk_push_outbox");
        builder.Property(m => m.Id).HasColumnName("id").ValueGeneratedNever();

        builder.Property(m => m.NotificationId).HasColumnName("notification_id").IsRequired();
        builder.Property(m => m.UserId).HasColumnName("user_id").IsRequired();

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

        builder.Property(m => m.NextAttemptAtUtc)
            .HasColumnName("next_attempt_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(m => m.LockedUntilUtc)
            .HasColumnName("locked_until_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.LastError).HasColumnName("last_error").HasMaxLength(500);

        builder.Property(m => m.ProcessedAtUtc)
            .HasColumnName("processed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(m => m.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne<Notification>()
            .WithMany()
            .HasForeignKey(m => m.NotificationId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_push_outbox_notifications_notification_id");

        builder.HasOne<User>()
            .WithMany()
            .HasForeignKey(m => m.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_push_outbox_users_user_id");

        // Idempotency: one push job per notification, ever.
        builder.HasIndex(m => m.NotificationId)
            .IsUnique()
            .HasDatabaseName("uq_push_outbox_notification_id");

        builder.HasIndex(m => new { m.NextAttemptAtUtc, m.Id })
            .HasFilter("status = 'Pending'")
            .HasDatabaseName("ix_push_outbox_pending_due");

        builder.HasIndex(m => m.ProcessedAtUtc)
            .HasFilter("status <> 'Pending'")
            .HasDatabaseName("ix_push_outbox_processed_at");

        builder.HasIndex(m => m.UserId)
            .HasDatabaseName("ix_push_outbox_user_id");
    }
}

public class PushDeliveryConfiguration : IEntityTypeConfiguration<PushDelivery>
{
    public void Configure(EntityTypeBuilder<PushDelivery> builder)
    {
        builder.ToTable("push_deliveries", table =>
        {
            table.HasCheckConstraint("ck_push_deliveries_receipt_attempt_count_non_negative", "receipt_attempt_count >= 0");
        });

        builder.HasKey(d => d.Id).HasName("pk_push_deliveries");
        builder.Property(d => d.Id).HasColumnName("id").ValueGeneratedNever();

        builder.Property(d => d.OutboxMessageId).HasColumnName("outbox_message_id").IsRequired();

        builder.Property(d => d.ExpoPushToken)
            .HasColumnName("expo_push_token")
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(d => d.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(d => d.TicketId).HasColumnName("ticket_id").HasMaxLength(100);

        builder.Property(d => d.ReceiptCheckAfterUtc)
            .HasColumnName("receipt_check_after_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(d => d.ReceiptAttemptCount)
            .HasColumnName("receipt_attempt_count")
            .HasDefaultValue(0)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(d => d.ErrorCode).HasColumnName("error_code").HasMaxLength(100);
        builder.Property(d => d.ErrorMessage).HasColumnName("error_message").HasMaxLength(500);

        builder.Property(d => d.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(d => d.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(d => d.OutboxMessage)
            .WithMany(m => m.Deliveries)
            .HasForeignKey(d => d.OutboxMessageId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_push_deliveries_push_outbox_outbox_message_id");

        // No FK to user_push_tokens on purpose: the token string is snapshotted, so a device being unregistered
        // concurrently with a send can never make the delivery bookkeeping fail.
        builder.Property(d => d.UserPushTokenId).HasColumnName("user_push_token_id");
        builder.Property(d => d.UserPushTokenId).IsRequired(false);

        // Mükerrer gönderim koruması: at most one delivery per (message, device).
        builder.HasIndex(d => new { d.OutboxMessageId, d.ExpoPushToken })
            .IsUnique()
            .HasDatabaseName("uq_push_deliveries_outbox_token");

        builder.HasIndex(d => d.ReceiptCheckAfterUtc)
            .HasFilter("status = 'Ticketed'")
            .HasDatabaseName("ix_push_deliveries_receipt_due");

        builder.HasIndex(d => d.UserPushTokenId)
            .HasFilter("user_push_token_id IS NOT NULL")
            .HasDatabaseName("ix_push_deliveries_user_push_token_id");
    }
}

public class NotificationFanoutJobConfiguration : IEntityTypeConfiguration<NotificationFanoutJob>
{
    public void Configure(EntityTypeBuilder<NotificationFanoutJob> builder)
    {
        builder.ToTable("notification_fanout_jobs", table =>
        {
            table.HasCheckConstraint("ck_notification_fanout_jobs_counts_non_negative", "processed_count >= 0 AND attempt_count >= 0");
        });

        builder.HasKey(j => j.Id).HasName("pk_notification_fanout_jobs");
        builder.Property(j => j.Id).HasColumnName("id").ValueGeneratedNever();

        builder.Property(j => j.Type)
            .HasColumnName("type")
            .HasConversion<string>()
            .HasMaxLength(40)
            .IsRequired();

        builder.Property(j => j.ActorUserId).HasColumnName("actor_user_id");
        builder.Property(j => j.Title).HasColumnName("title").HasMaxLength(160).IsRequired();
        builder.Property(j => j.Body).HasColumnName("body").HasMaxLength(500).IsRequired();
        builder.Property(j => j.ReferenceType).HasColumnName("reference_type").HasMaxLength(40).IsRequired();
        builder.Property(j => j.ReferenceId).HasColumnName("reference_id").IsRequired();
        builder.Property(j => j.DeduplicationKey).HasColumnName("deduplication_key").HasMaxLength(160).IsRequired();

        builder.Property(j => j.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(j => j.CursorUserId).HasColumnName("cursor_user_id");

        builder.Property(j => j.ProcessedCount)
            .HasColumnName("processed_count")
            .HasDefaultValue(0)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(j => j.AttemptCount)
            .HasColumnName("attempt_count")
            .HasDefaultValue(0)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(j => j.NextAttemptAtUtc)
            .HasColumnName("next_attempt_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(j => j.LastError).HasColumnName("last_error").HasMaxLength(500);

        builder.Property(j => j.CompletedAtUtc)
            .HasColumnName("completed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(j => j.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(j => j.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasIndex(j => j.DeduplicationKey)
            .IsUnique()
            .HasDatabaseName("uq_notification_fanout_jobs_deduplication_key");

        builder.HasIndex(j => new { j.NextAttemptAtUtc, j.CreatedAtUtc })
            .HasFilter("status = 'Pending'")
            .HasDatabaseName("ix_notification_fanout_jobs_pending_due");

        builder.HasIndex(j => j.CompletedAtUtc)
            .HasFilter("status <> 'Pending'")
            .HasDatabaseName("ix_notification_fanout_jobs_completed_at");
    }
}
