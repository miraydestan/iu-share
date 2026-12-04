using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class UserNotificationPreferenceConfiguration : IEntityTypeConfiguration<UserNotificationPreference>
{
    public void Configure(EntityTypeBuilder<UserNotificationPreference> builder)
    {
        builder.ToTable("user_notification_preferences");

        builder.HasKey(p => p.Id)
            .HasName("pk_user_notification_preferences");

        builder.Property(p => p.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(p => p.UserId)
            .HasColumnName("user_id")
            .IsRequired();

        builder.Property(p => p.PushEnabled)
            .HasColumnName("push_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.NewMessageEnabled)
            .HasColumnName("new_message_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.BorrowRequestEnabled)
            .HasColumnName("borrow_request_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.NewListingEnabled)
            .HasColumnName("new_listing_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.ListingFavoritedEnabled)
            .HasColumnName("listing_favorited_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.SystemEnabled)
            .HasColumnName("system_enabled")
            .HasDefaultValue(true)
            .ValueGeneratedNever()
            .IsRequired();

        builder.Property(p => p.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.Property(p => p.UpdatedAtUtc)
            .HasColumnName("updated_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(p => p.User)
            .WithOne(u => u.NotificationPreference)
            .HasForeignKey<UserNotificationPreference>(p => p.UserId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_user_notification_preferences_users_user_id");

        builder.HasIndex(p => p.UserId)
            .IsUnique()
            .HasDatabaseName("uq_user_notification_preferences_user_id");
    }
}
