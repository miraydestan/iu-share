using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class ConversationConfiguration : IEntityTypeConfiguration<Conversation>
{
    public void Configure(EntityTypeBuilder<Conversation> builder)
    {
        builder.ToTable("conversations", table =>
        {
            table.HasCheckConstraint(
                "ck_conversations_distinct_participants",
                "listing_owner_id <> participant_user_id");
        });

        builder.HasKey(c => c.Id)
            .HasName("pk_conversations");

        builder.Property(c => c.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(c => c.ListingId)
            .HasColumnName("listing_id")
            .IsRequired();

        builder.Property(c => c.ListingOwnerId)
            .HasColumnName("listing_owner_id")
            .IsRequired();

        builder.Property(c => c.ParticipantUserId)
            .HasColumnName("participant_user_id")
            .IsRequired();

        builder.Property(c => c.LastMessageAtUtc)
            .HasColumnName("last_message_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(c => c.OwnerDeletedAtUtc)
            .HasColumnName("owner_deleted_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(c => c.ParticipantDeletedAtUtc)
            .HasColumnName("participant_deleted_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(c => c.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(c => c.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(c => c.Listing)
            .WithMany(l => l.Conversations)
            .HasForeignKey(c => c.ListingId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_conversations_listings_listing_id");

        builder.HasOne(c => c.ListingOwner)
            .WithMany(u => u.ConversationsAsOwner)
            .HasForeignKey(c => c.ListingOwnerId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_conversations_users_listing_owner_id");

        builder.HasOne(c => c.ParticipantUser)
            .WithMany(u => u.ConversationsAsParticipant)
            .HasForeignKey(c => c.ParticipantUserId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_conversations_users_participant_user_id");

        builder.HasIndex(c => new { c.ListingId, c.ParticipantUserId })
            .IsUnique()
            .HasDatabaseName("uq_conversations_listing_participant");

        builder.HasIndex(c => new { c.ListingOwnerId, c.LastMessageAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_conversations_owner_last_msg");

        builder.HasIndex(c => new { c.ParticipantUserId, c.LastMessageAtUtc })
            .IsDescending(false, true)
            .HasDatabaseName("ix_conversations_participant_last_msg");
    }
}
