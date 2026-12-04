using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class NotificationConfiguration : IEntityTypeConfiguration<Notification>
{
    public void Configure(EntityTypeBuilder<Notification> builder)
    {
        builder.ToTable("notifications", table =>
        {
            table.HasCheckConstraint(
                "ck_notifications_reference_pair",
                "(reference_type IS NULL AND reference_id IS NULL) OR (reference_type IS NOT NULL AND reference_id IS NOT NULL)");
        });

        builder.HasKey(n => n.Id)
            .HasName("pk_notifications");

        builder.Property(n => n.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(n => n.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(n => n.ActorUserId)
            .HasColumnName("actor_user_id");

        builder.Property(n => n.Type)
            .HasColumnName("type")
            .HasConversion<string>()
            .HasMaxLength(40)
            .IsRequired();

        builder.Property(n => n.Title)
            .HasColumnName("title")
            .HasMaxLength(160)
            .IsRequired();

        builder.Property(n => n.Body)
            .HasColumnName("body")
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(n => n.ReferenceType)
            .HasColumnName("reference_type")
            .HasMaxLength(40);

        builder.Property(n => n.ReferenceId)
            .HasColumnName("reference_id");

        builder.Property(n => n.DeduplicationKey)
            .HasColumnName("deduplication_key")
            .HasMaxLength(160);

        builder.Property(n => n.IsRead)
            .HasColumnName("is_read")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(n => n.ReadAtUtc)
            .HasColumnName("read_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(n => n.PushSentAtUtc)
            .HasColumnName("push_sent_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(n => n.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(n => n.User)
            .WithMany(u => u.Notifications)
            .HasForeignKey(n => n.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_notifications_users_user_id");

        builder.HasOne(n => n.ActorUser)
            .WithMany()
            .HasForeignKey(n => n.ActorUserId)
            .OnDelete(DeleteBehavior.SetNull)
            .HasConstraintName("fk_notifications_users_actor_user_id");

        builder.HasIndex(n => new { n.UserId, n.CreatedAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_notifications_user_id_created_at");

        builder.HasIndex(n => n.UserId, "ix_notifications_user_unread")
            .HasFilter("is_read = false");

        builder.HasIndex(n => n.ActorUserId)
            .HasFilter("actor_user_id IS NOT NULL")
            .HasDatabaseName("ix_notifications_actor_user_id");

        builder.HasIndex(n => new { n.UserId, n.DeduplicationKey })
            .IsUnique()
            .HasFilter("deduplication_key IS NOT NULL")
            .HasDatabaseName("uq_notifications_user_deduplication_key");
    }
}
