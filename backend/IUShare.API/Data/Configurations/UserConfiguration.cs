using IUShare.API.Models;
using IUShare.API.Models.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class UserConfiguration : IEntityTypeConfiguration<User>
{
    public void Configure(EntityTypeBuilder<User> builder)
    {
        builder.ToTable("users", table =>
        {
            table.HasCheckConstraint(
                "ck_users_email_lowercase",
                "email = lower(email)");
            table.HasCheckConstraint(
                "ck_users_email_verification_consistency",
                "(is_email_verified = false AND email_verified_at_utc IS NULL) OR (is_email_verified = true AND email_verified_at_utc IS NOT NULL)");
            table.HasCheckConstraint(
                "ck_users_failed_login_count_non_negative",
                "failed_login_count >= 0");
            table.HasCheckConstraint(
                "ck_users_token_version_non_negative",
                "token_version >= 0");
        });

        builder.HasKey(u => u.Id)
            .HasName("pk_users");

        builder.Property(u => u.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(u => u.Email)
            .HasColumnName("email")
            .HasMaxLength(256)
            .IsRequired();

        builder.Property(u => u.PasswordHash)
            .HasColumnName("password_hash")
            .HasMaxLength(512)
            .IsRequired(false);

        builder.Property(u => u.FullName)
            .HasColumnName("full_name")
            .HasMaxLength(120)
            .IsRequired();

        builder.Property(u => u.BirthDate)
            .HasColumnName("birth_date")
            .HasColumnType("date");

        builder.Property(u => u.University)
            .HasColumnName("university")
            .HasMaxLength(150)
            .HasDefaultValue("İstanbul Üniversitesi")
            .IsRequired();

        builder.Property(u => u.Faculty)
            .HasColumnName("faculty")
            .HasMaxLength(150);

        builder.Property(u => u.Department)
            .HasColumnName("department")
            .HasMaxLength(150);

        builder.Property(u => u.Grade)
            .HasColumnName("grade")
            .HasMaxLength(50);

        builder.Property(u => u.AvatarUrl)
            .HasColumnName("avatar_url")
            .HasMaxLength(500);

        builder.Property(u => u.Role)
            .HasColumnName("role")
            .HasConversion<string>()
            .HasMaxLength(32)
            .HasDefaultValue(UserRole.Student)
            .IsRequired();

        builder.Property(u => u.IsEmailVerified)
            .HasColumnName("is_email_verified")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(u => u.EmailVerifiedAtUtc)
            .HasColumnName("email_verified_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(u => u.IsVerifiedStudent)
            .HasColumnName("is_verified_student")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(u => u.IsActive)
            .HasColumnName("is_active")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(u => u.PasswordChangedAtUtc)
            .HasColumnName("password_changed_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(u => u.FailedLoginCount)
            .HasColumnName("failed_login_count")
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(u => u.LockoutEndUtc)
            .HasColumnName("lockout_end_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(u => u.TokenVersion)
            .HasColumnName("token_version")
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(u => u.LastLoginAtUtc)
            .HasColumnName("last_login_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(u => u.DeletedAtUtc)
            .HasColumnName("deleted_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(u => u.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(u => u.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasIndex(u => u.Email)
            .IsUnique()
            .HasDatabaseName("uq_users_email");

        builder.HasIndex(u => u.IsActive)
            .HasDatabaseName("ix_users_is_active");

        builder.HasIndex(u => u.Faculty)
            .HasDatabaseName("ix_users_faculty");
    }
}
