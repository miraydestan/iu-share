using IUShare.API.Models;
using IUShare.API.Models.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class BorrowTransactionConfiguration : IEntityTypeConfiguration<BorrowTransaction>
{
    public void Configure(EntityTypeBuilder<BorrowTransaction> builder)
    {
        builder.ToTable("borrow_transactions", table =>
        {
            table.HasCheckConstraint(
                "ck_borrow_transactions_agreed_price_non_negative",
                "agreed_price IS NULL OR agreed_price >= 0");
            table.HasCheckConstraint(
                "ck_borrow_transactions_return_after_handover",
                "returned_at_utc IS NULL OR handed_over_at_utc IS NULL OR returned_at_utc >= handed_over_at_utc");
        });

        builder.HasKey(bt => bt.Id)
            .HasName("pk_borrow_transactions");

        builder.Property(bt => bt.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(bt => bt.BorrowRequestId)
            .HasColumnName("borrow_request_id")
            .IsRequired();

        var listingIdProperty = builder.Property(bt => bt.ListingId)
            .HasColumnName("listing_id")
            .IsRequired();
        listingIdProperty.Metadata.SetAfterSaveBehavior(PropertySaveBehavior.Throw);

        builder.Property(bt => bt.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .HasDefaultValue(BorrowTransactionStatus.AwaitingHandover)
            .IsRequired();

        builder.Property(bt => bt.AgreedPrice)
            .HasColumnName("agreed_price")
            .HasPrecision(10, 2);

        builder.Property(bt => bt.Currency)
            .HasColumnName("currency")
            .HasMaxLength(3)
            .HasDefaultValue("TRY")
            .IsRequired();

        builder.Property(bt => bt.HandoverLocation)
            .HasColumnName("handover_location")
            .HasMaxLength(150);

        builder.Property(bt => bt.DueDateUtc)
            .HasColumnName("due_date_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(bt => bt.HandedOverAtUtc)
            .HasColumnName("handed_over_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(bt => bt.BorrowerConfirmedReceiptAtUtc)
            .HasColumnName("borrower_confirmed_receipt_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(bt => bt.ReturnRequestedAtUtc)
            .HasColumnName("return_requested_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(bt => bt.ReturnedAtUtc)
            .HasColumnName("returned_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(bt => bt.Notes)
            .HasColumnName("notes")
            .HasMaxLength(1000);

        builder.Property(bt => bt.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(bt => bt.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property<uint>("xmin")
            .IsRowVersion();

        builder.HasOne(bt => bt.BorrowRequest)
            .WithOne(br => br.Transaction)
            .HasForeignKey<BorrowTransaction>(bt => bt.BorrowRequestId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_transactions_borrow_requests_borrow_request_id");

        builder.HasOne(bt => bt.Listing)
            .WithMany(l => l.BorrowTransactions)
            .HasForeignKey(bt => bt.ListingId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_transactions_listings_listing_id");

        builder.HasIndex(bt => bt.BorrowRequestId)
            .IsUnique()
            .HasDatabaseName("uq_borrow_transactions_borrow_request_id");

        builder.HasIndex(bt => bt.ListingId)
            .HasDatabaseName("ix_borrow_transactions_listing_id");

        builder.HasIndex(bt => bt.ListingId, "ux_borrow_transactions_one_active_per_listing")
            .IsUnique()
            .HasFilter("status NOT IN ('Returned', 'Cancelled')");

        builder.HasIndex(bt => new { bt.Status, bt.DueDateUtc }, "ix_borrow_transactions_status_due_date")
            .HasFilter("due_date_utc IS NOT NULL");
    }
}
