namespace IUShare.API.Models;

public class MessageAttachment
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid MessageId { get; set; }

    public Guid ConversationId { get; set; }

    public Guid UploaderId { get; set; }

    public string StorageKey { get; set; } = string.Empty;

    public string OriginalFileName { get; set; } = string.Empty;

    public string ContentType { get; set; } = string.Empty;

    public long FileSizeBytes { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public Message Message { get; set; } = null!;

    public Conversation Conversation { get; set; } = null!;

    public User Uploader { get; set; } = null!;
}
