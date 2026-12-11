using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace IUShare.API.Data;

public class ApplicationDbContext(
    DbContextOptions<ApplicationDbContext> options,
    TimeProvider? timeProvider = null) : DbContext(options)
{
    private readonly TimeProvider _timeProvider = timeProvider ?? TimeProvider.System;

    public DbSet<User> Users => Set<User>();

    public DbSet<Listing> Listings => Set<Listing>();

    public DbSet<ListingImage> ListingImages => Set<ListingImage>();

    public DbSet<BorrowRequest> BorrowRequests => Set<BorrowRequest>();

    public DbSet<BorrowTransaction> BorrowTransactions => Set<BorrowTransaction>();

    public DbSet<Favorite> Favorites => Set<Favorite>();

    public DbSet<Conversation> Conversations => Set<Conversation>();

    public DbSet<Message> Messages => Set<Message>();

    public DbSet<MessageAttachment> MessageAttachments => Set<MessageAttachment>();

    public DbSet<Notification> Notifications => Set<Notification>();

    public DbSet<UserPushToken> UserPushTokens => Set<UserPushToken>();

    public DbSet<UserNotificationPreference> UserNotificationPreferences => Set<UserNotificationPreference>();

    public DbSet<PushOutboxMessage> PushOutbox => Set<PushOutboxMessage>();

    public DbSet<PushDelivery> PushDeliveries => Set<PushDelivery>();

    public DbSet<NotificationFanoutJob> NotificationFanoutJobs => Set<NotificationFanoutJob>();

    public DbSet<MediaDeletionOutboxItem> MediaDeletionOutbox => Set<MediaDeletionOutboxItem>();

    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    public DbSet<EmailVerificationToken> EmailVerificationTokens => Set<EmailVerificationToken>();

    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();

    public DbSet<UserTermsAcceptance> UserTermsAcceptances => Set<UserTermsAcceptance>();

    public DbSet<UserBlock> UserBlocks => Set<UserBlock>();

    public DbSet<ContentReport> ContentReports => Set<ContentReport>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.ApplyConfigurationsFromAssembly(typeof(ApplicationDbContext).Assembly);
    }

    public override int SaveChanges(bool acceptAllChangesOnSuccess)
    {
        PrepareEntriesForSave();
        return base.SaveChanges(acceptAllChangesOnSuccess);
    }

    public override Task<int> SaveChangesAsync(
        bool acceptAllChangesOnSuccess,
        CancellationToken cancellationToken = default)
    {
        PrepareEntriesForSave();
        return base.SaveChangesAsync(acceptAllChangesOnSuccess, cancellationToken);
    }

    private void PrepareEntriesForSave()
    {
        var utcNow = _timeProvider.GetUtcNow().UtcDateTime;

        foreach (var entry in ChangeTracker.Entries())
        {
            if (entry.State == EntityState.Added)
            {
                var idProperty = entry.Metadata.FindProperty("Id");
                if (idProperty?.ClrType == typeof(Guid) &&
                    entry.Property("Id").CurrentValue is Guid id &&
                    id == Guid.Empty)
                {
                    entry.Property("Id").CurrentValue = Guid.CreateVersion7();
                }

                if (entry.Metadata.FindProperty("CreatedAtUtc")?.ClrType == typeof(DateTime) &&
                    entry.Property("CreatedAtUtc").CurrentValue is DateTime createdAt &&
                    createdAt == default)
                {
                    entry.Property("CreatedAtUtc").CurrentValue = utcNow;
                }

                if (entry.Metadata.FindProperty("UpdatedAtUtc")?.ClrType == typeof(DateTime) &&
                    entry.Property("UpdatedAtUtc").CurrentValue is DateTime updatedAt &&
                    updatedAt == default)
                {
                    entry.Property("UpdatedAtUtc").CurrentValue = utcNow;
                }

                ValidateUtcDateTimes(entry);
            }
            else if (entry.State == EntityState.Modified)
            {
                if (entry.Metadata.FindProperty("CreatedAtUtc")?.ClrType == typeof(DateTime))
                {
                    entry.Property("CreatedAtUtc").IsModified = false;
                }

                if (entry.Metadata.FindProperty("UpdatedAtUtc")?.ClrType == typeof(DateTime))
                {
                    entry.Property("UpdatedAtUtc").CurrentValue = utcNow;
                }

                ValidateUtcDateTimes(entry);
            }
        }
    }

    private static void ValidateUtcDateTimes(EntityEntry entry)
    {
        foreach (var property in entry.Properties)
        {
            var clrType = property.Metadata.ClrType;
            if (clrType != typeof(DateTime) && clrType != typeof(DateTime?))
            {
                continue;
            }

            if (entry.State == EntityState.Modified && !property.IsModified)
            {
                continue;
            }

            if (property.CurrentValue is DateTime dateTime && dateTime.Kind != DateTimeKind.Utc)
            {
                throw new InvalidOperationException(
                    $"Property '{entry.Metadata.ClrType.Name}.{property.Metadata.Name}' must use DateTimeKind.Utc, but received DateTimeKind.{dateTime.Kind}.");
            }
        }
    }
}
