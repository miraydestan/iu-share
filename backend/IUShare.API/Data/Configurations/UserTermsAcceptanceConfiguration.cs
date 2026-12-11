using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class UserTermsAcceptanceConfiguration : IEntityTypeConfiguration<UserTermsAcceptance>
{
    public void Configure(EntityTypeBuilder<UserTermsAcceptance> builder)
    {
        builder.ToTable("user_terms_acceptances");

        builder.HasKey(x => x.Id)
            .HasName("pk_user_terms_acceptances");

        builder.Property(x => x.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(x => x.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(x => x.TermsVersion)
            .HasColumnName("terms_version")
            .HasMaxLength(32)
            .IsRequired();

        builder.Property(x => x.AcceptedAtUtc)
            .HasColumnName("accepted_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(x => x.User)
            .WithMany()
            .HasForeignKey(x => x.UserId)
            .HasConstraintName("fk_user_terms_acceptances_users_user_id")
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(x => new { x.UserId, x.TermsVersion })
            .IsUnique()
            .HasDatabaseName("uq_user_terms_acceptances_user_id_terms_version");
    }
}
