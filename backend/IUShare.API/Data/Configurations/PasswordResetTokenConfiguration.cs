using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class PasswordResetTokenConfiguration : IEntityTypeConfiguration<PasswordResetToken>
{
    public void Configure(EntityTypeBuilder<PasswordResetToken> builder)
    {
        builder.ToTable("password_reset_tokens", table =>
        {
            table.HasCheckConstraint(
                "ck_password_reset_tokens_expires_after_created",
                "expires_at_utc > created_at_utc");
            table.HasCheckConstraint(
                "ck_password_reset_tokens_consumed_after_created",
                "consumed_at_utc IS NULL OR consumed_at_utc >= created_at_utc");
            table.HasCheckConstraint(
                "ck_password_reset_tokens_revoked_after_created",
                "revoked_at_utc IS NULL OR revoked_at_utc >= created_at_utc");
            table.HasCheckConstraint(
                "ck_password_reset_tokens_consumed_or_revoked_only",
                "consumed_at_utc IS NULL OR revoked_at_utc IS NULL");
            table.HasCheckConstraint(
                "ck_password_reset_tokens_attempt_count_non_negative",
                "attempt_count >= 0");
            table.HasCheckConstraint(
                "ck_password_reset_tokens_token_hash_not_blank",
                "length(btrim(token_hash)) > 0");
        });

        builder.HasKey(t => t.Id)
            .HasName("pk_password_reset_tokens");

        builder.Property(t => t.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(t => t.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(t => t.TokenHash)
            .HasColumnName("token_hash")
            .HasMaxLength(128)
            .IsRequired();

        builder.Property(t => t.ExpiresAtUtc)
            .HasColumnName("expires_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(t => t.ConsumedAtUtc)
            .HasColumnName("consumed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(t => t.RevokedAtUtc)
            .HasColumnName("revoked_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(t => t.AttemptCount)
            .HasColumnName("attempt_count")
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(t => t.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(t => t.RequestedByIp)
            .HasColumnName("requested_by_ip")
            .HasMaxLength(64);

        builder.HasOne(t => t.User)
            .WithMany(u => u.PasswordResetTokens)
            .HasForeignKey(t => t.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_password_reset_tokens_users_user_id");

        builder.HasIndex(t => new { t.UserId, t.TokenHash })
            .IsUnique()
            .HasDatabaseName("uq_password_reset_tokens_user_id_token_hash");

        builder.HasIndex(t => new { t.UserId, t.CreatedAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_password_reset_tokens_user_id_created_at");

        builder.HasIndex(t => t.UserId)
            .IsUnique()
            .HasFilter("consumed_at_utc IS NULL AND revoked_at_utc IS NULL")
            .HasDatabaseName("uq_password_reset_tokens_user_id_active");

        builder.HasIndex(t => t.ExpiresAtUtc)
            .HasDatabaseName("ix_password_reset_tokens_expires_at_utc");
    }
}
