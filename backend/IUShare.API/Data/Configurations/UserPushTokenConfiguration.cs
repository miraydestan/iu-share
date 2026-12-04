using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class UserPushTokenConfiguration : IEntityTypeConfiguration<UserPushToken>
{
    public void Configure(EntityTypeBuilder<UserPushToken> builder)
    {
        builder.ToTable("user_push_tokens", table =>
        {
            table.HasCheckConstraint(
                "ck_user_push_tokens_failure_count_non_negative",
                "failure_count >= 0");
            table.HasCheckConstraint(
                "ck_user_push_tokens_token_not_blank",
                "length(btrim(expo_push_token)) > 0");
        });

        builder.HasKey(t => t.Id)
            .HasName("pk_user_push_tokens");

        builder.Property(t => t.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(t => t.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(t => t.ExpoPushToken)
            .HasColumnName("expo_push_token")
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(t => t.Platform)
            .HasColumnName("platform")
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(t => t.DeviceId)
            .HasColumnName("device_id")
            .HasMaxLength(128);

        builder.Property(t => t.DeviceName)
            .HasColumnName("device_name")
            .HasMaxLength(120);

        builder.Property(t => t.AppVersion)
            .HasColumnName("app_version")
            .HasMaxLength(32);

        builder.Property(t => t.IsActive)
            .HasColumnName("is_active")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(t => t.FailureCount)
            .HasColumnName("failure_count")
            .HasDefaultValue(0)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(t => t.LastFailureReason)
            .HasColumnName("last_failure_reason")
            .HasMaxLength(250);

        builder.Property(t => t.LastUsedAtUtc)
            .HasColumnName("last_used_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(t => t.InvalidatedAtUtc)
            .HasColumnName("invalidated_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(t => t.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(t => t.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(t => t.User)
            .WithMany(u => u.PushTokens)
            .HasForeignKey(t => t.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_user_push_tokens_users_user_id");

        builder.HasIndex(t => t.ExpoPushToken)
            .IsUnique()
            .HasDatabaseName("uq_user_push_tokens_expo_push_token");

        builder.HasIndex(t => t.UserId)
            .HasFilter("is_active = true")
            .HasDatabaseName("ix_user_push_tokens_user_id_active");

        builder.HasIndex(t => new { t.UserId, t.DeviceId })
            .HasFilter("device_id IS NOT NULL")
            .HasDatabaseName("ix_user_push_tokens_user_device");
    }
}
