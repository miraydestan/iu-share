using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

/// <summary>
/// Central configuration for configurable retention cleanup of categories whose legal retention
/// periods are pending final legal approval. All category-level physical deletions default to
/// disabled (and DryRun defaults to true) so production never deletes unapproved data automatically.
/// </summary>
public sealed class RetentionOptions
{
    public const string SectionName = "Retention";

    public bool WorkerEnabled { get; set; } = true;

    public int IntervalMinutes { get; set; } = 60;

    public int BatchSize { get; set; } = 200;

    public bool DryRun { get; set; } = true;

    public bool TwoSidedDeletedConversationCleanupEnabled { get; set; }

    public int TwoSidedDeletedConversationRetentionDays { get; set; } = 30;

    public bool InactivePushTokenCleanupEnabled { get; set; }

    public int InactivePushTokenRetentionDays { get; set; } = 30;

    public bool ReadNotificationCleanupEnabled { get; set; }

    public int ReadNotificationRetentionDays { get; set; } = 90;
}

public sealed class RetentionOptionsValidator : IValidateOptions<RetentionOptions>
{
    public ValidateOptionsResult Validate(string? name, RetentionOptions options)
    {
        var failures = new List<string>();

        if (options.IntervalMinutes is < 1 or > 10080)
        {
            failures.Add("Retention:IntervalMinutes must be between 1 and 10080.");
        }

        if (options.BatchSize is < 1 or > 5000)
        {
            failures.Add("Retention:BatchSize must be between 1 and 5000.");
        }

        if (options.TwoSidedDeletedConversationRetentionDays < 1)
        {
            failures.Add("Retention:TwoSidedDeletedConversationRetentionDays must be at least 1.");
        }

        if (options.InactivePushTokenRetentionDays < 1)
        {
            failures.Add("Retention:InactivePushTokenRetentionDays must be at least 1.");
        }

        if (options.ReadNotificationRetentionDays < 1)
        {
            failures.Add("Retention:ReadNotificationRetentionDays must be at least 1.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }
}
