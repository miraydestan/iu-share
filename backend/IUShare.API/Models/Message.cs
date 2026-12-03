namespace IUShare.API.Models;

public class Message
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid ConversationId { get; set; }

    public Guid SenderId { get; set; }

    public Guid? ReplyToMessageId { get; set; }

    public Guid? ClientMessageId { get; set; }

    public string Content { get; set; } = string.Empty;

    public bool HasAttachments { get; set; }

    public DateTime? DeliveredAtUtc { get; set; }

    public bool IsRead { get; set; }

    public DateTime? ReadAtUtc { get; set; }

    public bool IsDeleted { get; set; }

    public DateTime? DeletedAtUtc { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public Conversation Conversation { get; set; } = null!;

    public User Sender { get; set; } = null!;

    public Message? ReplyToMessage { get; set; }

    public ICollection<Message> Replies { get; set; } = new List<Message>();

    public ICollection<MessageAttachment> Attachments { get; set; } = new List<MessageAttachment>();
}
