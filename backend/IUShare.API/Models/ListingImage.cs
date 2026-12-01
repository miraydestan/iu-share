namespace IUShare.API.Models;

public class ListingImage
{
    public Guid Id { get; set; } = Guid.CreateVersion7();

    public Guid ListingId { get; set; }

    public string ImageUrl { get; set; } = string.Empty;

    public string? StorageKey { get; set; }

    public string? ContentType { get; set; }

    public long? FileSizeBytes { get; set; }

    public int DisplayOrder { get; set; }

    public bool IsPrimary { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public Listing Listing { get; set; } = null!;
}
