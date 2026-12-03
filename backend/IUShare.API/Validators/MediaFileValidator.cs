using IUShare.API.Exceptions;

namespace IUShare.API.Validators;

public sealed record ValidatedImageFile(
    string CanonicalContentType,
    string CanonicalExtension,
    string SanitizedFileName,
    long SizeBytes);

public static class MediaFileValidator
{
    private static readonly HashSet<string> AllowedExtensions = new(StringComparer.OrdinalIgnoreCase)
    {
        ".jpg",
        ".jpeg",
        ".png",
        ".webp"
    };

    private static readonly HashSet<string> AllowedMimeTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp"
    };

    public static async Task<ValidatedImageFile> ValidateImageAsync(
        IFormFile? file,
        long maxBytes,
        string fieldName = "file",
        CancellationToken cancellationToken = default)
    {
        if (file is null || file.Length <= 0)
        {
            throw new ValidationException(fieldName, "Please select a non-empty image file.");
        }

        if (file.Length > maxBytes)
        {
            var maxMb = Math.Round(maxBytes / (1024d * 1024d), 1);
            throw new ValidationException(fieldName, $"Image size must not exceed {maxMb} MB.");
        }

        var rawFileName = Path.GetFileName(file.FileName ?? string.Empty).Trim();
        var extension = Path.GetExtension(rawFileName);
        if (!string.IsNullOrEmpty(extension) && !AllowedExtensions.Contains(extension))
        {
            throw new ValidationException(
                fieldName,
                "Only JPG, PNG, and WebP image files are allowed.");
        }

        if (!string.IsNullOrWhiteSpace(file.ContentType) &&
            !AllowedMimeTypes.Contains(file.ContentType.Split(';')[0].Trim()))
        {
            throw new ValidationException(
                fieldName,
                "Unsupported image MIME type. Allowed types: image/jpeg, image/png, image/webp.");
        }

        // Verify actual binary magic bytes instead of trusting client filename or Content-Type header.
        var header = new byte[12];
        int bytesRead;
        await using (var stream = file.OpenReadStream())
        {
            bytesRead = await stream.ReadAsync(header.AsMemory(0, header.Length), cancellationToken);
        }

        var detected = DetectImageFormat(header.AsSpan(0, bytesRead));
        if (detected is null)
        {
            throw new ValidationException(
                fieldName,
                "File content is not a valid JPG, PNG, or WebP image.");
        }

        var (canonicalContentType, canonicalExtension) = detected.Value;

        // Reject mismatched extension vs magic bytes (e.g. PNG renamed to .jpg or disguised payload).
        if (!string.IsNullOrEmpty(extension) && !ExtensionMatchesFormat(extension, canonicalExtension))
        {
            throw new ValidationException(
                fieldName,
                "File extension does not match the actual image content.");
        }

        var sanitizedFileName = SanitizeDisplayFileName(rawFileName, canonicalExtension);

        return new ValidatedImageFile(
            canonicalContentType,
            canonicalExtension,
            sanitizedFileName,
            file.Length);
    }

    private static (string ContentType, string Extension)? DetectImageFormat(ReadOnlySpan<byte> header)
    {
        // JPEG: FF D8 FF
        if (header.Length >= 3 &&
            header[0] == 0xFF &&
            header[1] == 0xD8 &&
            header[2] == 0xFF)
        {
            return ("image/jpeg", ".jpg");
        }

        // PNG: 89 50 4E 47 0D 0A 1A 0A
        if (header.Length >= 8 &&
            header[0] == 0x89 &&
            header[1] == 0x50 &&
            header[2] == 0x4E &&
            header[3] == 0x47 &&
            header[4] == 0x0D &&
            header[5] == 0x0A &&
            header[6] == 0x1A &&
            header[7] == 0x0A)
        {
            return ("image/png", ".png");
        }

        // WebP: RIFF....WEBP
        if (header.Length >= 12 &&
            header[0] == (byte)'R' &&
            header[1] == (byte)'I' &&
            header[2] == (byte)'F' &&
            header[3] == (byte)'F' &&
            header[8] == (byte)'W' &&
            header[9] == (byte)'E' &&
            header[10] == (byte)'B' &&
            header[11] == (byte)'P')
        {
            return ("image/webp", ".webp");
        }

        return null;
    }

    private static bool ExtensionMatchesFormat(string extension, string canonicalExtension) =>
        canonicalExtension switch
        {
            ".jpg" => extension.Equals(".jpg", StringComparison.OrdinalIgnoreCase) ||
                      extension.Equals(".jpeg", StringComparison.OrdinalIgnoreCase),
            ".png" => extension.Equals(".png", StringComparison.OrdinalIgnoreCase),
            ".webp" => extension.Equals(".webp", StringComparison.OrdinalIgnoreCase),
            _ => false
        };

    private static string SanitizeDisplayFileName(string rawName, string canonicalExtension)
    {
        if (string.IsNullOrWhiteSpace(rawName))
        {
            return $"image{canonicalExtension}";
        }

        var cleaned = new string(rawName
            .Where(ch => !char.IsControl(ch) && ch is not '/' and not '\\' and not ':' and not '*' and not '?' and not '"' and not '<' and not '>' and not '|')
            .ToArray())
            .Trim();

        if (string.IsNullOrWhiteSpace(cleaned))
        {
            return $"image{canonicalExtension}";
        }

        if (cleaned.Length > 200)
        {
            cleaned = cleaned[..200];
        }

        return cleaned;
    }
}
