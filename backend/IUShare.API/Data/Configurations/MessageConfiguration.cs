using IUShare.API.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace IUShare.API.Data.Configurations;

public class MessageConfiguration : IEntityTypeConfiguration<Message>
{
    public void Configure(EntityTypeBuilder<Message> builder)
    {
        builder.ToTable("messages", table =>
        {
            table.HasCheckConstraint(
                "ck_messages_content_not_blank",
                "length(btrim(content)) > 0 OR has_attachments = true");
            table.HasCheckConstraint(
                "ck_messages_no_self_reply",
                "reply_to_message_id IS NULL OR reply_to_message_id <> id");
        });

        builder.HasKey(m => m.Id)
            .HasName("pk_messages");

        builder.Property(m => m.Id)
            .HasColumnName("id")
            .ValueGeneratedNever();

        builder.Property(m => m.ConversationId)
            .HasColumnName("conversation_id")
            .IsRequired();

        builder.Property(m => m.SenderId)
            .HasColumnName("sender_id")
            .IsRequired();

        builder.Property(m => m.ReplyToMessageId)
            .HasColumnName("reply_to_message_id");

        builder.Property(m => m.ClientMessageId)
            .HasColumnName("client_message_id");

        builder.Property(m => m.Content)
            .HasColumnName("content")
            .HasMaxLength(2000)
            .IsRequired();

        builder.Property(m => m.HasAttachments)
            .HasColumnName("has_attachments")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(m => m.DeliveredAtUtc)
            .HasColumnName("delivered_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.IsRead)
            .HasColumnName("is_read")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(m => m.ReadAtUtc)
            .HasColumnName("read_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.IsDeleted)
            .HasColumnName("is_deleted")
            .HasDefaultValue(false)
            .IsRequired();

        builder.Property(m => m.DeletedAtUtc)
            .HasColumnName("deleted_at_utc")
            .HasColumnType("timestamp with time zone");

        builder.Property(m => m.CreatedAtUtc)
            .HasColumnName("created_at_utc")
            .HasColumnType("timestamp with time zone")
            .IsRequired();

        builder.HasOne(m => m.Conversation)
            .WithMany(c => c.Messages)
            .HasForeignKey(m => m.ConversationId)
            .OnDelete(DeleteBehavior.Cascade)
            .HasConstraintName("fk_messages_conversations_conversation_id");

        builder.HasOne(m => m.Sender)
            .WithMany()
            .HasForeignKey(m => m.SenderId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("fk_messages_users_sender_id");

        builder.HasOne(m => m.ReplyToMessage)
            .WithMany(m => m.Replies)
            .HasForeignKey(m => m.ReplyToMessageId)
            .OnDelete(DeleteBehavior.SetNull)
            .HasConstraintName("fk_messages_messages_reply_to_message_id");

        builder.HasIndex(m => new { m.ConversationId, m.CreatedAtUtc })
            .HasDatabaseName("ix_messages_conversation_id_created_at");

        builder.HasIndex(m => m.SenderId)
            .HasDatabaseName("ix_messages_sender_id");

        builder.HasIndex(m => new { m.ConversationId, m.SenderId }, "ix_messages_unread")
            .HasFilter("is_read = false AND is_deleted = false");

        builder.HasIndex(m => m.ReplyToMessageId)
            .HasFilter("reply_to_message_id IS NOT NULL")
            .HasDatabaseName("ix_messages_reply_to_message_id");

        builder.HasIndex(m => new { m.ConversationId, m.SenderId, m.ClientMessageId })
            .IsUnique()
            .HasFilter("client_message_id IS NOT NULL")
            .HasDatabaseName("uq_messages_conversation_sender_client_id");
    }
}
