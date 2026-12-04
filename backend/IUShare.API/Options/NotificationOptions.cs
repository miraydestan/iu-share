using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

/// <summary>
/// Expo Push transport settings. <see cref="AccessToken"/> is a secret and must only be supplied via
/// .NET User Secrets or environment variables (ExpoPush__AccessToken); it is never stored in appsettings.json.
/// </summary>
public sealed class ExpoPushOptions
{
    public const string SectionName = "ExpoPush";

    public bool Enabled { get; set; } = true;

    public string BaseUrl { get; set; } = "https://exp.host";

    public string? AccessToken { get; set; }

    public int TimeoutSeconds { get; set; } = 20;

    /// <summary>Expo accepts at most 100 messages per send request.</summary>
    public int SendBatchSize { get; set; } = 100;

    /// <summary>Expo accepts at most 1000 ticket ids per receipt request.</summary>
    public int ReceiptBatchSize { get; set; } = 300;
}

public sealed class NotificationDeliveryOptions
{
    public const string SectionName = "NotificationDelivery";

    public bool WorkerEnabled { get; set; } = true;

    public int PollIntervalSeconds { get; set; } = 3;

    public int FanoutBatchSize { get; set; } = 500;

    public int OutboxBatchSize { get; set; } = 100;

    public int MaxAttempts { get; set; } = 6;

    public int RetryBaseSeconds { get; set; } = 30;

    public int RetryMaxSeconds { get; set; } = 3600;

    public int LeaseSeconds { get; set; } = 120;

    /// <summary>Outbox messages older than this are skipped instead of pushed (stale notifications are noise).</summary>
    public int MaxPushAgeHours { get; set; } = 24;

    /// <summary>Expo recommends waiting at least 15 minutes before requesting receipts.</summary>
    public int ReceiptDelayMinutes { get; set; } = 15;

    public int ReceiptRetryMinutes { get; set; } = 10;

    /// <summary>Expo keeps receipts for 24 hours; later ticket checks are marked Expired.</summary>
    public int ReceiptMaxAgeHours { get; set; } = 24;

    public int MaxActiveTokensPerUser { get; set; } = 10;

    public int RetentionDays { get; set; } = 14;
}

public sealed class ExpoPushOptionsValidator(IHostEnvironment hostEnvironment) : IValidateOptions<ExpoPushOptions>
{
    public ValidateOptionsResult Validate(string? name, ExpoPushOptions options)
    {
        var failures = new List<string>();
        var isDevOrTest = hostEnvironment.IsDevelopment() || hostEnvironment.IsEnvironment("Testing");

        if (!Uri.TryCreate(options.BaseUrl, UriKind.Absolute, out var uri) ||
            (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
        {
            failures.Add("ExpoPush:BaseUrl must be an absolute http(s) URL.");
        }
        else if (uri.Scheme == Uri.UriSchemeHttp && !isDevOrTest)
        {
            failures.Add("ExpoPush:BaseUrl must use https outside Development and Testing.");
        }

        if (options.AccessToken is not null &&
            !string.Equals(options.AccessToken, options.AccessToken.Trim(), StringComparison.Ordinal))
        {
            failures.Add("ExpoPush:AccessToken must not contain leading or trailing whitespace.");
        }

        if (options.TimeoutSeconds is < 3 or > 120)
        {
            failures.Add("ExpoPush:TimeoutSeconds must be between 3 and 120.");
        }

        if (options.SendBatchSize is < 1 or > 100)
        {
            failures.Add("ExpoPush:SendBatchSize must be between 1 and 100.");
        }

        if (options.ReceiptBatchSize is < 1 or > 1000)
        {
            failures.Add("ExpoPush:ReceiptBatchSize must be between 1 and 1000.");
        }

        return failures.Count > 0 ? ValidateOptionsResult.Fail(failures) : ValidateOptionsResult.Success;
    }
}

public sealed class NotificationDeliveryOptionsValidator : IValidateOptions<NotificationDeliveryOptions>
{
    public ValidateOptionsResult Validate(string? name, NotificationDeliveryOptions options)
    {
        var failures = new List<string>();

        if (options.PollIntervalSeconds is < 1 or > 300)
        {
            failures.Add("NotificationDelivery:PollIntervalSeconds must be between 1 and 300.");
        }

        if (options.FanoutBatchSize is < 10 or > 5000)
        {
            failures.Add("NotificationDelivery:FanoutBatchSize must be between 10 and 5000.");
        }

        if (options.OutboxBatchSize is < 1 or > 1000)
        {
            failures.Add("NotificationDelivery:OutboxBatchSize must be between 1 and 1000.");
        }

        if (options.MaxAttempts is < 1 or > 20)
        {
            failures.Add("NotificationDelivery:MaxAttempts must be between 1 and 20.");
        }

        if (options.RetryBaseSeconds is < 1 or > 3600 || options.RetryMaxSeconds < options.RetryBaseSeconds || options.RetryMaxSeconds > 86_400)
        {
            failures.Add("NotificationDelivery retry backoff settings are out of range.");
        }

        if (options.LeaseSeconds is < 10 or > 3600)
        {
            failures.Add("NotificationDelivery:LeaseSeconds must be between 10 and 3600.");
        }

        if (options.MaxPushAgeHours is < 1 or > 168)
        {
            failures.Add("NotificationDelivery:MaxPushAgeHours must be between 1 and 168.");
        }

        if (options.ReceiptDelayMinutes is < 0 or > 120 || options.ReceiptRetryMinutes is < 1 or > 120)
        {
            failures.Add("NotificationDelivery receipt timing settings are out of range.");
        }

        if (options.ReceiptMaxAgeHours is < 1 or > 24)
        {
            failures.Add("NotificationDelivery:ReceiptMaxAgeHours must be between 1 and 24.");
        }

        if (options.MaxActiveTokensPerUser is < 1 or > 50)
        {
            failures.Add("NotificationDelivery:MaxActiveTokensPerUser must be between 1 and 50.");
        }

        if (options.RetentionDays is < 1 or > 365)
        {
            failures.Add("NotificationDelivery:RetentionDays must be between 1 and 365.");
        }

        return failures.Count > 0 ? ValidateOptionsResult.Fail(failures) : ValidateOptionsResult.Success;
    }
}
