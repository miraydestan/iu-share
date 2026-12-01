using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class FavoriteConfiguration : IEntityTypeConfiguration<Favorite>
{
    public void Configure(EntityTypeBuilder<Favorite> builder)
    {
        builder.ToTable("favorites");

        builder.HasKey(f => f.Id)
            .HasName("pk_favorites");

        builder.Property(f => f.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(f => f.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(f => f.ListingId)
            .HasColumnName("listing_id")
            .IsRequired();

        builder.Property(f => f.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(f => f.User)
            .WithMany(u => u.Favorites)
            .HasForeignKey(f => f.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_favorites_users_user_id");

        builder.HasOne(f => f.Listing)
            .WithMany(l => l.Favorites)
            .HasForeignKey(f => f.ListingId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_favorites_listings_listing_id");

        builder.HasIndex(f => new { f.UserId, f.ListingId })
            .IsUnique()
            .HasDatabaseName("uq_favorites_user_id_listing_id");

        builder.HasIndex(f => new { f.UserId, f.CreatedAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_favorites_user_id_created_at");

        builder.HasIndex(f => f.ListingId)
            .HasDatabaseName("ix_favorites_listing_id");
    }
}
