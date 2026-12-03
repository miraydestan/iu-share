using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class MessageAttachmentConfiguration : IEntityTypeConfiguration<MessageAttachment>
{
    public void Configure(EntityTypeBuilder<MessageAttachment> builder)
    {
        builder.ToTable("message_attachments", table =>
        {
            table.HasCheckConstraint(
                "ck_message_attachments_file_size_positive",
                "file_size_bytes > 0");
        });

        builder.HasKey(a => a.Id)
            .HasName("pk_message_attachments");

        builder.Property(a => a.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(a => a.MessageId)
            .HasColumnName("message_id")
            .IsRequired();

        builder.Property(a => a.ConversationId)
            .HasColumnName("conversation_id")
            .IsRequired();

        builder.Property(a => a.UploaderId)
            .HasColumnName("uploader_id")
            .IsRequired();

        builder.Property(a => a.StorageKey)
            .HasColumnName("storage_key")
            .HasMaxLength(500)
            .IsRequired();

        builder.Property(a => a.OriginalFileName)
            .HasColumnName("original_file_name")
            .HasMaxLength(255)
            .IsRequired();

        builder.Property(a => a.ContentType)
            .HasColumnName("content_type")
            .HasMaxLength(100)
            .IsRequired();

        builder.Property(a => a.FileSizeBytes)
            .HasColumnName("file_size_bytes")
            .IsRequired();

        builder.Property(a => a.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(a => a.Message)
            .WithMany(m => m.Attachments)
            .HasForeignKey(a => a.MessageId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_message_attachments_messages_message_id");

        builder.HasOne(a => a.Conversation)
            .WithMany()
            .HasForeignKey(a => a.ConversationId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_message_attachments_conversations_conversation_id");

        builder.HasOne(a => a.Uploader)
            .WithMany()
            .HasForeignKey(a => a.UploaderId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_message_attachments_users_uploader_id");

        builder.HasIndex(a => a.StorageKey)
            .IsUnique()
            .HasDatabaseName("uq_message_attachments_storage_key");

        builder.HasIndex(a => a.MessageId)
            .HasDatabaseName("ix_message_attachments_message_id");

        builder.HasIndex(a => a.ConversationId)
            .HasDatabaseName("ix_message_attachments_conversation_id");
    }
}
