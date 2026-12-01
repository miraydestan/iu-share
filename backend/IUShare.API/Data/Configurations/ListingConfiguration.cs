using IUShare.API.Models;
using IUShare.API.Models.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class ListingConfiguration : IEntityTypeConfiguration<Listing>
{
    public void Configure(EntityTypeBuilder<Listing> builder)
    {
        builder.ToTable("listings", table =>
        {
            table.HasCheckConstraint(
                "ck_listings_price_non_negative",
                "price IS NULL OR price >= 0");
            table.HasCheckConstraint(
                "ck_listings_view_count_non_negative",
                "view_count >= 0");
            table.HasCheckConstraint(
                "ck_listings_duration_days_positive",
                "duration_days IS NULL OR duration_days > 0");
            table.HasCheckConstraint(
                "ck_listings_sale_rules",
                "type <> 'Sale' OR (condition IS NOT NULL AND rental_period IS NULL AND ((is_free = true AND price IS NULL) OR (is_free = false AND price IS NOT NULL AND price > 0)))");
            table.HasCheckConstraint(
                "ck_listings_rent_rules",
                "type <> 'Rent' OR (condition IS NOT NULL AND is_free = false AND price IS NOT NULL AND price > 0 AND rental_period IS NOT NULL)");
            table.HasCheckConstraint(
                "ck_listings_borrow_need_rules",
                "type <> 'BorrowNeed' OR (is_free = true AND price IS NULL AND rental_period IS NULL AND condition IS NULL)");
        });

        builder.HasKey(l => l.Id)
            .HasName("pk_listings");

        builder.Property(l => l.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(l => l.OwnerId)
            .HasColumnName("owner_id")
            .IsRequired();

        builder.Property(l => l.Title)
            .HasColumnName("title")
            .HasMaxLength(160)
            .IsRequired();

        builder.Property(l => l.Description)
            .HasColumnName("description")
            .HasColumnType("text")
            .IsRequired();

        builder.Property(l => l.Category)
            .HasColumnName("category")
            .HasConversion<string>()
            .HasMaxLength(40)
            .IsRequired();

        builder.Property(l => l.Type)
            .HasColumnName("type")
            .HasConversion<string>()
            .HasMaxLength(24)
            .IsRequired();

        builder.Property(l => l.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .HasDefaultValue(ListingStatus.Active)
            .IsRequired();

        builder.Property(l => l.Condition)
            .HasColumnName("condition")
            .HasConversion<string>()
            .HasMaxLength(24);

        builder.Property(l => l.Price)
            .HasColumnName("price")
            .HasPrecision(10, 2);

        builder.Property(l => l.Currency)
            .HasColumnName("currency")
            .HasMaxLength(3)
            .HasDefaultValue("TRY")
            .IsRequired();

        builder.Property(l => l.IsFree)
            .HasColumnName("is_free")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(l => l.RentalPeriod)
            .HasColumnName("rental_period")
            .HasConversion<string>()
            .HasMaxLength(24);

        builder.Property(l => l.DurationText)
            .HasColumnName("duration_text")
            .HasMaxLength(100);

        builder.Property(l => l.DurationDays)
            .HasColumnName("duration_days");

        builder.Property(l => l.Location)
            .HasColumnName("location")
            .HasMaxLength(150)
            .IsRequired();

        builder.Property(l => l.ViewCount)
            .HasColumnName("view_count")
            .HasDefaultValue(0)
            .IsRequired();

        builder.Property(l => l.IsDeleted)
            .HasColumnName("is_deleted")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(l => l.DeletedAtUtc)
            .HasColumnName("deleted_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(l => l.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(l => l.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(l => l.Owner)
            .WithMany(u => u.Listings)
            .HasForeignKey(l => l.OwnerId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_listings_users_owner_id");

        builder.HasIndex(l => new { l.Type, l.Status, l.CreatedAtUtc }, "ix_listings_type_status_created_at")
            .IsDescending(false, false, true)
            .HasFilter("is_deleted = false");

        builder.HasIndex(l => new { l.Category, l.Status }, "ix_listings_category_status")
            .HasFilter("is_deleted = false");

        builder.HasIndex(l => new { l.OwnerId, l.CreatedAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_listings_owner_id_created_at");

        builder.HasIndex(l => l.Price, "ix_listings_price")
            .HasFilter("is_deleted = false AND status = 'Active'");

        builder.HasIndex(l => l.DurationDays, "ix_listings_duration_days")
            .HasFilter("is_deleted = false AND type = 'BorrowNeed'");
    }
}
