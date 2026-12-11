using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class UserBlockConfiguration : IEntityTypeConfiguration<UserBlock>
{
    public void Configure(EntityTypeBuilder<UserBlock> builder)
    {
        builder.ToTable("user_blocks", table =>
        {
            table.HasCheckConstraint(
                "ck_user_blocks_no_self_block",
                "blocker_user_id <> blocked_user_id");
        });

        builder.HasKey(x => x.Id)
            .HasName("pk_user_blocks");

        builder.Property(x => x.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(x => x.BlockerUserId)
            .HasColumnName("blocker_user_id")
            .IsRequired();

        builder.Property(x => x.BlockedUserId)
            .HasColumnName("blocked_user_id")
            .IsRequired();

        builder.Property(x => x.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(x => x.BlockerUser)
            .WithMany()
            .HasForeignKey(x => x.BlockerUserId)
            .HasConstraintName("fk_user_blocks_users_blocker_user_id")
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.BlockedUser)
            .WithMany()
            .HasForeignKey(x => x.BlockedUserId)
            .HasConstraintName("fk_user_blocks_users_blocked_user_id")
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(x => new { x.BlockerUserId, x.BlockedUserId })
            .IsUnique()
            .HasDatabaseName("uq_user_blocks_blocker_blocked");

        builder.HasIndex(x => x.BlockedUserId)
            .HasDatabaseName("ix_user_blocks_blocked_user_id");
    }
}
