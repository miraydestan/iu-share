using System.Text.Json.Serialization;

namespace IUShare.API.Services.Interfaces;

public sealed class ExpoPushMessage
{
    [JsonPropertyName("to")]
    public string To { get; set; } = string.Empty;

    [JsonPropertyName("title")]
    public string Title { get; set; } = string.Empty;

    [JsonPropertyName("body")]
    public string Body { get; set; } = string.Empty;

    [JsonPropertyName("data")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public Dictionary<string, string?>? Data { get; set; }

    [JsonPropertyName("sound")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Sound { get; set; } = "default";

    [JsonPropertyName("channelId")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? ChannelId { get; set; }

    [JsonPropertyName("priority")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public string? Priority { get; set; } = "high";

    [JsonPropertyName("ttl")]
    [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
    public int? TtlSeconds { get; set; }
}

public sealed record ExpoPushTicket(string Status, string? Id, string? ErrorCode, string? Message)
{
    public bool IsOk => string.Equals(Status, "ok", StringComparison.OrdinalIgnoreCase);
}

public sealed record ExpoPushReceipt(string Status, string? ErrorCode, string? Message)
{
    public bool IsOk => string.Equals(Status, "ok", StringComparison.OrdinalIgnoreCase);
}

/// <summary>
/// Raised for request-level Expo failures. <see cref="IsRetryable"/> is true for network errors, timeouts,
/// HTTP 429 and 5xx (and auth/config errors an operator can fix), false for malformed-request errors.
/// </summary>
public sealed class ExpoPushException(string message, bool isRetryable, Exception? innerException = null)
    : Exception(message, innerException)
{
    public bool IsRetryable { get; } = isRetryable;
}

public interface IExpoPushClient
{
    /// <summary>Sends up to 100 messages; the returned tickets are positionally aligned with <paramref name="messages"/>.</summary>
    Task<IReadOnlyList<ExpoPushTicket>> SendAsync(
        IReadOnlyList<ExpoPushMessage> messages,
        CancellationToken cancellationToken = default);

    /// <summary>Fetches receipts; ticket ids that Expo has no receipt for yet are absent from the result.</summary>
    Task<IReadOnlyDictionary<string, ExpoPushReceipt>> GetReceiptsAsync(
        IReadOnlyList<string> ticketIds,
        CancellationToken cancellationToken = default);
}
