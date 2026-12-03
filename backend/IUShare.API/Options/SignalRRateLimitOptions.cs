using Microsoft.Extensions.Options;

namespace IUShare.API.Options;

public sealed class SignalRRateLimitOptions
{
    public const string SectionName = "SignalRRateLimit";

    public int SendMessagePermitLimit { get; set; } = 60;

    public int SendMessageWindowSeconds { get; set; } = 60;
}

public sealed class SignalRRateLimitOptionsValidator : IValidateOptions<SignalRRateLimitOptions>
{
    public ValidateOptionsResult Validate(string? name, SignalRRateLimitOptions options)
    {
        var failures = new List<string>();

        if (options.SendMessagePermitLimit is < 1 or > 10_000)
        {
            failures.Add("SignalRRateLimit:SendMessagePermitLimit must be between 1 and 10000.");
        }

        if (options.SendMessageWindowSeconds is < 1 or > 3600)
        {
            failures.Add("SignalRRateLimit:SendMessageWindowSeconds must be between 1 and 3600.");
        }

        return failures.Count > 0
            ? ValidateOptionsResult.Fail(failures)
            : ValidateOptionsResult.Success;
    }
}
