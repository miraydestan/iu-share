using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class ListingImageConfiguration : IEntityTypeConfiguration<ListingImage>
{
    public void Configure(EntityTypeBuilder<ListingImage> builder)
    {
        builder.ToTable("listing_images", table =>
        {
            table.HasCheckConstraint(
                "ck_listing_images_display_order_non_negative",
                "display_order >= 0");
            table.HasCheckConstraint(
                "ck_listing_images_file_size_positive",
                "file_size_bytes IS NULL OR file_size_bytes > 0");
        });

        builder.HasKey(li => li.Id)
            .HasName("pk_listing_images");

        builder.Property(li => li.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(li => li.ListingId)
            .HasColumnName("listing_id")
            .IsRequired();

        builder.Property(li => li.ImageUrl)
            .HasColumnName("image_url")
            .HasMaxLength(1000)
            .IsRequired();

        builder.Property(li => li.StorageKey)
            .HasColumnName("storage_key")
            .HasMaxLength(500);

        builder.Property(li => li.ContentType)
            .HasColumnName("content_type")
            .HasMaxLength(100);

        builder.Property(li => li.FileSizeBytes)
            .HasColumnName("file_size_bytes");

        builder.Property(li => li.DisplayOrder)
            .HasColumnName("display_order")
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(li => li.IsPrimary)
            .HasColumnName("is_primary")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(li => li.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(li => li.Listing)
            .WithMany(l => l.Images)
            .HasForeignKey(li => li.ListingId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_listing_images_listings_listing_id");

        builder.HasIndex(li => new { li.ListingId, li.DisplayOrder })
            .HasDatabaseName("ix_listing_images_listing_id_display_order");

        builder.HasIndex(li => li.ListingId, "ux_listing_images_one_primary_per_listing")
            .IsUnique()
            .HasFilter("is_primary = true");
    }
}
