using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

public sealed class StorageOptions
{
    public const string SectionName = "Storage";
    public const string LocalProvider = "Local";

    public string Provider { get; set; } = LocalProvider;

    public string LocalRootPath { get; set; } = "storage";

    public long MaxListingImageBytes { get; set; } = 5 * 1024 * 1024;

    public long MaxMessageAttachmentBytes { get; set; } = 5 * 1024 * 1024;

    public int MaxImagesPerListing { get; set; } = 8;

    public int MaxAttachmentsPerMessage { get; set; } = 4;
}

public sealed class StorageOptionsValidator : IValidateOptions<StorageOptions>
{
    public ValidateOptionsResult Validate(string? name, StorageOptions options)
    {
        var failures = new List<string>();

        if (!string.Equals(options.Provider, StorageOptions.LocalProvider, StringComparison.OrdinalIgnoreCase))
        {
            failures.Add(
                $"Storage:Provider '{options.Provider}' is not configured in this build. " +
                $"Use '{StorageOptions.LocalProvider}' or register a cloud storage provider implementation.");
        }

        if (string.IsNullOrWhiteSpace(options.LocalRootPath))
        {
            failures.Add("Storage:LocalRootPath must not be empty.");
        }

        if (options.MaxListingImageBytes is < 1024 or > 25 * 1024 * 1024)
        {
            failures.Add("Storage:MaxListingImageBytes must be between 1 KB and 25 MB.");
        }

        if (options.MaxMessageAttachmentBytes is < 1024 or > 25 * 1024 * 1024)
        {
            failures.Add("Storage:MaxMessageAttachmentBytes must be between 1 KB and 25 MB.");
        }

        if (options.MaxImagesPerListing is < 1 or > 20)
        {
            failures.Add("Storage:MaxImagesPerListing must be between 1 and 20.");
        }

        if (options.MaxAttachmentsPerMessage is < 1 or > 10)
        {
            failures.Add("Storage:MaxAttachmentsPerMessage must be between 1 and 10.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }
}
