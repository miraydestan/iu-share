using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class RefreshTokenConfiguration : IEntityTypeConfiguration<RefreshToken>
{
    public void Configure(EntityTypeBuilder<RefreshToken> builder)
    {
        builder.ToTable("refresh_tokens", table =>
        {
            table.HasCheckConstraint(
                "ck_refresh_tokens_expires_after_created",
                "expires_at_utc > created_at_utc");
            table.HasCheckConstraint(
                "ck_refresh_tokens_family_id_not_empty",
                "family_id <> '00000000-0000-0000-0000-000000000000'::uuid");
            table.HasCheckConstraint(
                "ck_refresh_tokens_replaced_by_not_self",
                "replaced_by_token_id IS NULL OR replaced_by_token_id <> id");
            table.HasCheckConstraint(
                "ck_refresh_tokens_replaced_implies_revoked",
                "replaced_by_token_id IS NULL OR revoked_at_utc IS NOT NULL");
            table.HasCheckConstraint(
                "ck_refresh_tokens_revoked_after_created",
                "revoked_at_utc IS NULL OR revoked_at_utc >= created_at_utc");
            table.HasCheckConstraint(
                "ck_refresh_tokens_revoked_reason_requires_revoked",
                "revoked_reason IS NULL OR revoked_at_utc IS NOT NULL");
            table.HasCheckConstraint(
                "ck_refresh_tokens_token_hash_not_blank",
                "length(btrim(token_hash)) > 0");
        });

        builder.HasKey(rt => rt.Id)
            .HasName("pk_refresh_tokens");

        builder.Property(rt => rt.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(rt => rt.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(rt => rt.TokenHash)
            .HasColumnName("token_hash")
            .HasMaxLength(128)
            .IsRequired();

        builder.Property(rt => rt.FamilyId)
            .HasColumnName("family_id")
            .IsRequired();

        builder.Property(rt => rt.ReplacedByTokenId)
            .HasColumnName("replaced_by_token_id");

        builder.Property(rt => rt.ExpiresAtUtc)
            .HasColumnName("expires_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(rt => rt.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(rt => rt.RevokedAtUtc)
            .HasColumnName("revoked_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(rt => rt.RevokedReason)
            .HasColumnName("revoked_reason")
            .HasMaxLength(100);

        builder.Property(rt => rt.DeviceName)
            .HasColumnName("device_name")
            .HasMaxLength(120);

        builder.Property(rt => rt.CreatedByIp)
            .HasColumnName("created_by_ip")
            .HasMaxLength(64);

        builder.HasOne(rt => rt.User)
            .WithMany(u => u.RefreshTokens)
            .HasForeignKey(rt => rt.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_refresh_tokens_users_user_id");

        builder.HasOne(rt => rt.ReplacedByToken)
            .WithMany()
            .HasForeignKey(rt => rt.ReplacedByTokenId)
            .OnDelete(DeleteBehavior.SetNull)
            .HasConstraintName("fk_refresh_tokens_refresh_tokens_replaced_by_token_id");

        builder.HasIndex(rt => rt.TokenHash)
            .IsUnique()
            .HasDatabaseName("uq_refresh_tokens_token_hash");

        builder.HasIndex(rt => rt.FamilyId)
            .HasDatabaseName("ix_refresh_tokens_family_id");

        builder.HasIndex(rt => rt.UserId)
            .HasFilter("revoked_at_utc IS NULL")
            .HasDatabaseName("ix_refresh_tokens_user_id_active");

        builder.HasIndex(rt => rt.ExpiresAtUtc)
            .HasDatabaseName("ix_refresh_tokens_expires_at_utc");

        builder.HasIndex(rt => rt.ReplacedByTokenId)
            .IsUnique()
            .HasFilter("replaced_by_token_id IS NOT NULL")
            .HasDatabaseName("uq_refresh_tokens_replaced_by_token_id");
    }
}
