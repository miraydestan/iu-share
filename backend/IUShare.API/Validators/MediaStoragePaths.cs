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
    public const string AvatarsRootSegment = "avatars";
    private const string AvatarUrlPrefix = "/api/media/avatars/";

    public static string BuildListingCategoryDirectory(Guid listingId) =>
        $"{ListingsRootSegment}/{listingId:N}";

    public static string BuildMessageCategoryDirectory(Guid conversationId) =>
        $"{MessagesRootSegment}/{conversationId:N}";

    public static string BuildAvatarCategoryDirectory(Guid userId) =>
        $"{AvatarsRootSegment}/{userId:N}";

    public static string BuildAvatarPublicUrl(Guid userId, string fileName) =>
        $"{AvatarUrlPrefix}{userId:D}/{fileName}";

    public static bool IsValidListingStorageKey(Guid listingId, string? storageKey) =>
        listingId != Guid.Empty &&
        IsValidScopedStorageKey(ListingsRootSegment, listingId.ToString("N"), storageKey);

    public static bool IsValidMessageAttachmentStorageKey(Guid conversationId, string? storageKey) =>
        conversationId != Guid.Empty &&
        IsValidScopedStorageKey(MessagesRootSegment, conversationId.ToString("N"), storageKey);

    public static bool IsValidAvatarStorageKey(Guid userId, string? storageKey) =>
        userId != Guid.Empty &&
        IsValidScopedStorageKey(AvatarsRootSegment, userId.ToString("N"), storageKey);

    public static bool TryExtractAvatarStorageKeyForUser(Guid userId, string? avatarUrl, out string storageKey)
    {
        storageKey = string.Empty;
        if (userId == Guid.Empty || string.IsNullOrWhiteSpace(avatarUrl))
        {
            return false;
        }

        var trimmed = avatarUrl.Trim();
        var expectedPrefix = $"{AvatarUrlPrefix}{userId:D}/";
        if (!trimmed.StartsWith(expectedPrefix, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        var fileName = trimmed[expectedPrefix.Length..];
        if (string.IsNullOrWhiteSpace(fileName) || fileName.Contains('/') || fileName.Contains('?'))
        {
            return false;
        }

        var candidate = $"{AvatarsRootSegment}/{userId:N}/{fileName}";
        if (!IsValidAvatarStorageKey(userId, candidate))
        {
            return false;
        }

        storageKey = candidate;
        return true;
    }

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
