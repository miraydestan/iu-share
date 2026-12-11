using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

public sealed class StorageOptions
{
    public const string SectionName = "Storage";
    public const string LocalProvider = "Local";
    public const string AzureBlobProvider = "AzureBlob";

    public string Provider { get; set; } = LocalProvider;

    public string LocalRootPath { get; set; } = "storage";

    /// <summary>
    /// Azure Blob Storage connection string supplied via environment variables, User Secrets,
    /// or Azure Container Apps secrets. Never hardcode in appsettings.json.
    /// </summary>
    public string? AzureBlobConnectionString { get; set; }

    public string ContainerName { get; set; } = string.Empty;

    public long MaxListingImageBytes { get; set; } = 5 * 1024 * 1024;

    public long MaxMessageAttachmentBytes { get; set; } = 5 * 1024 * 1024;

    public int MaxImagesPerListing { get; set; } = 8;

    public int MaxAttachmentsPerMessage { get; set; } = 4;

    /// <summary>
    /// Operational cleanup window (in days) for completed technical media deletion outbox records.
    /// Not a legal data retention period.
    /// </summary>
    public int CompletedDeletionOutboxRetentionDays { get; set; } = 14;
}

public sealed partial class StorageOptionsValidator(IHostEnvironment? hostEnvironment = null) : IValidateOptions<StorageOptions>
{
    private bool IsDevelopmentOrTesting =>
        hostEnvironment is null ||
        hostEnvironment.IsDevelopment() ||
        hostEnvironment.IsEnvironment("Testing");

    public ValidateOptionsResult Validate(string? name, StorageOptions options)
    {
        var failures = new List<string>();

        if (string.Equals(options.Provider, StorageOptions.LocalProvider, StringComparison.OrdinalIgnoreCase))
        {
            if (!IsDevelopmentOrTesting)
            {
                failures.Add(
                    $"Storage:Provider '{StorageOptions.LocalProvider}' is permitted only in Development and Testing environments. " +
                    $"Use '{StorageOptions.AzureBlobProvider}' in Production.");
            }

            if (string.IsNullOrWhiteSpace(options.LocalRootPath))
            {
                failures.Add("Storage:LocalRootPath must not be empty.");
            }
        }
        else if (string.Equals(options.Provider, StorageOptions.AzureBlobProvider, StringComparison.OrdinalIgnoreCase))
        {
            if (string.IsNullOrWhiteSpace(options.AzureBlobConnectionString))
            {
                failures.Add("Storage:AzureBlobConnectionString is required when Storage:Provider is 'AzureBlob'.");
            }

            if (string.IsNullOrWhiteSpace(options.ContainerName) ||
                !ValidContainerNameRegex().IsMatch(options.ContainerName))
            {
                failures.Add(
                    "Storage:ContainerName must be 3-63 characters long, contain only lowercase letters, numbers, " +
                    "and single hyphens, and start and end with a letter or number.");
            }
        }
        else
        {
            failures.Add(
                $"Storage:Provider '{options.Provider}' is not supported. " +
                $"Use '{StorageOptions.LocalProvider}' or '{StorageOptions.AzureBlobProvider}'.");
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

    [GeneratedRegex("^[a-z0-9](?!.*--)[a-z0-9-]{1,61}[a-z0-9]$", RegexOptions.CultureInvariant)]
    private static partial Regex ValidContainerNameRegex();
}
