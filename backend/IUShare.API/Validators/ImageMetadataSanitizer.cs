using System.Buffers.Binary;
using System.Text;
using IUShare.API.Exceptions;

namespace IUShare.API.Validators;

/// <summary>
/// Strips EXIF, GPS, XMP, IPTC, comment, and timestamp metadata from validated JPEG, PNG, and WebP
/// image streams before they are persisted to storage, without altering visual image quality.
/// </summary>
public static class ImageMetadataSanitizer
{
    private static readonly byte[] PngSignature = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A];

    private static readonly HashSet<string> PngMetadataChunks = new(StringComparer.Ordinal)
    {
        "eXIf",
        "tEXt",
        "zTXt",
        "iTXt",
        "tIME"
    };

    public static async Task<MemoryStream> StripMetadataAsync(
        Stream input,
        string canonicalContentType,
        string fieldName = "file",
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(input);

        using var buffer = new MemoryStream();
        if (input.CanSeek)
        {
            input.Position = 0;
        }

        await input.CopyToAsync(buffer, cancellationToken);
        var bytes = buffer.ToArray();

        var sanitizedBytes = canonicalContentType.ToLowerInvariant() switch
        {
            "image/jpeg" => StripJpegMetadata(bytes, fieldName),
            "image/png" => StripPngMetadata(bytes, fieldName),
            "image/webp" => StripWebpMetadata(bytes, fieldName),
            _ => throw new ValidationException(fieldName, "Unsupported image MIME type for metadata sanitization.")
        };

        return new MemoryStream(sanitizedBytes, writable: false);
    }

    private static byte[] StripJpegMetadata(byte[] data, string fieldName)
    {
        if (data.Length < 4 || data[0] != 0xFF || data[1] != 0xD8)
        {
            throw new ValidationException(fieldName, "File content is not a valid JPG image.");
        }

        using var output = new MemoryStream(data.Length);
        output.Write(data, 0, 2); // SOI

        var pos = 2;
        while (pos < data.Length)
        {
            // Advance to next 0xFF marker byte
            if (data[pos] != 0xFF)
            {
                // Unexpected non-marker data before SOS: copy remainder safely
                output.Write(data, pos, data.Length - pos);
                break;
            }

            while (pos < data.Length && data[pos] == 0xFF)
            {
                pos++;
            }

            if (pos >= data.Length)
            {
                break;
            }

            var marker = data[pos];
            pos++;

            if (marker == 0x00)
            {
                continue;
            }

            // EOI
            if (marker == 0xD9)
            {
                output.WriteByte(0xFF);
                output.WriteByte(marker);
                break;
            }

            // Standalone markers (RST0..RST7, TEM)
            if (marker is >= 0xD0 and <= 0xD7 or 0x01)
            {
                output.WriteByte(0xFF);
                output.WriteByte(marker);
                continue;
            }

            // SOS (Start of Scan): copy marker + scan data until end
            if (marker == 0xDA)
            {
                output.WriteByte(0xFF);
                output.WriteByte(marker);
                output.Write(data, pos, data.Length - pos);
                break;
            }

            if (pos + 2 > data.Length)
            {
                throw new ValidationException(fieldName, "Corrupted JPEG segment header.");
            }

            var segmentLength = BinaryPrimitives.ReadUInt16BigEndian(data.AsSpan(pos, 2));
            if (segmentLength < 2 || pos + segmentLength > data.Length)
            {
                throw new ValidationException(fieldName, "Corrupted JPEG segment length.");
            }

            // Strip APP1..APP15 (EXIF, GPS, XMP, IPTC, ICC, Adobe, etc.) and COM (0xFE)
            var isMetadataSegment = (marker is >= 0xE1 and <= 0xEF) || marker == 0xFE;
            if (!isMetadataSegment)
            {
                output.WriteByte(0xFF);
                output.WriteByte(marker);
                output.Write(data, pos, segmentLength);
            }

            pos += segmentLength;
        }

        return output.ToArray();
    }

    private static byte[] StripPngMetadata(byte[] data, string fieldName)
    {
        if (data.Length < 8 || !data.AsSpan(0, 8).SequenceEqual(PngSignature))
        {
            throw new ValidationException(fieldName, "File content is not a valid PNG image.");
        }

        using var output = new MemoryStream(data.Length);
        output.Write(data, 0, 8);

        var pos = 8;
        while (pos + 12 <= data.Length)
        {
            var chunkLength = BinaryPrimitives.ReadUInt32BigEndian(data.AsSpan(pos, 4));
            if (chunkLength > int.MaxValue - 12 || pos + 12 + (int)chunkLength > data.Length)
            {
                throw new ValidationException(fieldName, "Corrupted PNG chunk length.");
            }

            var chunkType = Encoding.ASCII.GetString(data, pos + 4, 4);
            var totalChunkBytes = 12 + (int)chunkLength;

            if (!PngMetadataChunks.Contains(chunkType))
            {
                output.Write(data, pos, totalChunkBytes);
            }

            pos += totalChunkBytes;

            if (string.Equals(chunkType, "IEND", StringComparison.Ordinal))
            {
                break;
            }
        }

        return output.ToArray();
    }

    private static byte[] StripWebpMetadata(byte[] data, string fieldName)
    {
        if (data.Length < 12 ||
            data[0] != (byte)'R' || data[1] != (byte)'I' || data[2] != (byte)'F' || data[3] != (byte)'F' ||
            data[8] != (byte)'W' || data[9] != (byte)'E' || data[10] != (byte)'B' || data[11] != (byte)'P')
        {
            throw new ValidationException(fieldName, "File content is not a valid WebP image.");
        }

        using var output = new MemoryStream(data.Length);
        output.Write(data, 0, 12);

        var pos = 12;
        while (pos + 8 <= data.Length)
        {
            var fourCc = Encoding.ASCII.GetString(data, pos, 4);
            var chunkSize = BinaryPrimitives.ReadUInt32LittleEndian(data.AsSpan(pos + 4, 4));
            var paddedSize = chunkSize + (chunkSize & 1);

            if (paddedSize > int.MaxValue - 8 || pos + 8 + (int)paddedSize > data.Length)
            {
                throw new ValidationException(fieldName, "Corrupted WebP chunk length.");
            }

            var totalChunkBytes = 8 + (int)paddedSize;
            var isMetadataChunk = fourCc is "EXIF" or "XMP ";

            if (!isMetadataChunk)
            {
                if (fourCc == "VP8X" && chunkSize >= 1)
                {
                    // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) flags in VP8X header
                    var chunkCopy = data.AsSpan(pos, totalChunkBytes).ToArray();
                    chunkCopy[8] = (byte)(chunkCopy[8] & ~0x0C);
                    output.Write(chunkCopy, 0, chunkCopy.Length);
                }
                else
                {
                    output.Write(data, pos, totalChunkBytes);
                }
            }

            pos += totalChunkBytes;
        }

        var result = output.ToArray();
        if (result.Length >= 8)
        {
            BinaryPrimitives.WriteUInt32LittleEndian(result.AsSpan(4, 4), (uint)(result.Length - 8));
        }

        return result;
    }
}
