using IUShare.API.Models;
using IUShare.API.Models.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class BorrowRequestConfiguration : IEntityTypeConfiguration<BorrowRequest>
{
    public void Configure(EntityTypeBuilder<BorrowRequest> builder)
    {
        builder.ToTable("borrow_requests", table =>
        {
            table.HasCheckConstraint(
                "ck_borrow_requests_distinct_users",
                "borrower_id <> lender_id");
            table.HasCheckConstraint(
                "ck_borrow_requests_initiator_is_participant",
                "initiated_by_user_id = borrower_id OR initiated_by_user_id = lender_id");
            table.HasCheckConstraint(
                "ck_borrow_requests_date_range",
                "(requested_start_date_utc IS NULL AND requested_end_date_utc IS NULL) OR (requested_start_date_utc IS NOT NULL AND requested_end_date_utc IS NOT NULL AND requested_end_date_utc > requested_start_date_utc)");
            table.HasCheckConstraint(
                "ck_borrow_requests_duration_days_positive",
                "requested_duration_days IS NULL OR requested_duration_days > 0");
        });

        builder.HasKey(br => br.Id)
            .HasName("pk_borrow_requests");

        builder.Property(br => br.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(br => br.ListingId)
            .HasColumnName("listing_id")
            .IsRequired();

        builder.Property(br => br.BorrowerId)
            .HasColumnName("borrower_id")
            .IsRequired();

        builder.Property(br => br.LenderId)
            .HasColumnName("lender_id")
            .IsRequired();

        builder.Property(br => br.InitiatedByUserId)
            .HasColumnName("initiated_by_user_id")
            .IsRequired();

        builder.Property(br => br.Status)
            .HasColumnName("status")
            .HasConversion<string>()
            .HasMaxLength(24)
            .HasDefaultValue(BorrowRequestStatus.Pending)
            .IsRequired();

        builder.Property(br => br.RequestedStartDateUtc)
            .HasColumnName("requested_start_date_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(br => br.RequestedEndDateUtc)
            .HasColumnName("requested_end_date_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(br => br.RequestedDurationDays)
            .HasColumnName("requested_duration_days");

        builder.Property(br => br.RequestedDurationText)
            .HasColumnName("requested_duration_text")
            .HasMaxLength(100);

        builder.Property(br => br.Message)
            .HasColumnName("message")
            .HasMaxLength(1000);

        builder.Property(br => br.ResponseNote)
            .HasColumnName("response_note")
            .HasMaxLength(500);

        builder.Property(br => br.RespondedAtUtc)
            .HasColumnName("responded_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(br => br.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(br => br.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property<uint>("xmin")
            .IsRowVersion();

        builder.HasOne(br => br.Listing)
            .WithMany(l => l.BorrowRequests)
            .HasForeignKey(br => br.ListingId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_requests_listings_listing_id");

        builder.HasOne(br => br.Borrower)
            .WithMany(u => u.BorrowRequestsAsBorrower)
            .HasForeignKey(br => br.BorrowerId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_requests_users_borrower_id");

        builder.HasOne(br => br.Lender)
            .WithMany(u => u.BorrowRequestsAsLender)
            .HasForeignKey(br => br.LenderId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_requests_users_lender_id");

        builder.HasOne(br => br.InitiatedByUser)
            .WithMany()
            .HasForeignKey(br => br.InitiatedByUserId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_borrow_requests_users_initiated_by_user_id");

        builder.HasIndex(br => new { br.ListingId, br.BorrowerId, br.LenderId }, "ux_borrow_requests_active_pending")
            .IsUnique()
            .HasFilter("status = 'Pending'");

        builder.HasIndex(br => new { br.ListingId, br.Status })
            .HasDatabaseName("ix_borrow_requests_listing_id_status");

        builder.HasIndex(br => new { br.BorrowerId, br.Status })
            .HasDatabaseName("ix_borrow_requests_borrower_id_status");

        builder.HasIndex(br => new { br.LenderId, br.Status })
            .HasDatabaseName("ix_borrow_requests_lender_id_status");

        builder.HasIndex(br => br.InitiatedByUserId)
            .HasDatabaseName("ix_borrow_requests_initiated_by_user_id");
    }
}
