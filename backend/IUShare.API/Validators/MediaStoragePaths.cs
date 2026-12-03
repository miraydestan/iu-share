using System.Text.RegularExpressions;

namespace IUShare.API.Validators;

/// <summary>
/// Enforces strict resource-scoped local storage keys so a listing image record can only
/// reference files under listings/{listingId}/ and a message attachment can only reference
/// files under messages/{conversationId}/.
/// </summary>
public static partial class MediaStoragePaths
{
    public const string ListingsRootSegment = "listings";
    public const string MessagesRootSegment = "messages";

    public static string BuildListingCategoryDirectory(Guid listingId) =>
        $"{ListingsRootSegment}/{listingId:N}";

    public static string BuildMessageCategoryDirectory(Guid conversationId) =>
        $"{MessagesRootSegment}/{conversationId:N}";

    public static bool IsValidListingStorageKey(Guid listingId, string? storageKey) =>
        listingId != Guid.Empty &&
        IsValidScopedStorageKey(ListingsRootSegment, listingId.ToString("N"), storageKey);

    public static bool IsValidMessageAttachmentStorageKey(Guid conversationId, string? storageKey) =>
        conversationId != Guid.Empty &&
        IsValidScopedStorageKey(MessagesRootSegment, conversationId.ToString("N"), storageKey);

    private static bool IsValidScopedStorageKey(
        string expectedRootSegment,
        string expectedOwnerSegment,
        string? storageKey)
    {
        if (string.IsNullOrWhiteSpace(storageKey) ||
            storageKey.Length > 500 ||
            storageKey.Contains('\0') ||
            storageKey.Contains('\\') ||
            storageKey.Contains(':') ||
            storageKey.StartsWith('/') ||
            storageKey.Contains("..", StringComparison.Ordinal))
        {
            return false;
        }

        var segments = storageKey.Split('/');
        if (segments.Length != 3)
        {
            return false;
        }

        return string.Equals(segments[0], expectedRootSegment, StringComparison.Ordinal) &&
               string.Equals(segments[1], expectedOwnerSegment, StringComparison.Ordinal) &&
               SafeStoredImageFileNameRegex().IsMatch(segments[2]);
    }

    [GeneratedRegex(@"^[a-zA-Z0-9_-]+\.(jpg|png|webp)$", RegexOptions.CultureInvariant)]
    private static partial Regex SafeStoredImageFileNameRegex();
}
