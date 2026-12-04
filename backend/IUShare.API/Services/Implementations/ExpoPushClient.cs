using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using IUShare.API.Options;
using IUShare.API.Services.Interfaces;
using Microsoft.Extensions.Options;

namespace IUShare.API.Services.Implementations;

public sealed class ExpoPushClient(
    HttpClient httpClient,
    IOptions<ExpoPushOptions> options,
    ILogger<ExpoPushClient> logger) : IExpoPushClient
{
    private const string SendPath = "--/api/v2/push/send";
    private const string ReceiptsPath = "--/api/v2/push/getReceipts";

    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    public async Task<IReadOnlyList<ExpoPushTicket>> SendAsync(
        IReadOnlyList<ExpoPushMessage> messages,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(messages);
        if (messages.Count == 0)
        {
            return [];
        }

        if (messages.Count > 100)
        {
            throw new ArgumentException("Expo accepts at most 100 messages per request.", nameof(messages));
        }

        using var root = await PostAsync(SendPath, JsonContent.Create(messages, options: JsonOptions), cancellationToken);

        if (!root.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array)
        {
            throw new ExpoPushException("Expo push response did not contain a ticket array.", isRetryable: true);
        }

        var tickets = new List<ExpoPushTicket>(data.GetArrayLength());
        foreach (var item in data.EnumerateArray())
        {
            tickets.Add(new ExpoPushTicket(
                ReadString(item, "status") ?? "error",
                ReadString(item, "id"),
                ReadDetailsError(item),
                ReadString(item, "message")));
        }

        return tickets;
    }

    public async Task<IReadOnlyDictionary<string, ExpoPushReceipt>> GetReceiptsAsync(
        IReadOnlyList<string> ticketIds,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(ticketIds);
        if (ticketIds.Count == 0)
        {
            return new Dictionary<string, ExpoPushReceipt>();
        }

        if (ticketIds.Count > 1000)
        {
            throw new ArgumentException("Expo accepts at most 1000 ticket ids per request.", nameof(ticketIds));
        }

        using var root = await PostAsync(
            ReceiptsPath,
            JsonContent.Create(new { ids = ticketIds }, options: JsonOptions),
            cancellationToken);

        var receipts = new Dictionary<string, ExpoPushReceipt>(StringComparer.Ordinal);

        if (!root.RootElement.TryGetProperty("data", out var data))
        {
            throw new ExpoPushException("Expo receipts response did not contain data.", isRetryable: true);
        }

        // Expo returns an id -> receipt map; unknown/not-yet-available ids are simply absent.
        if (data.ValueKind == JsonValueKind.Object)
        {
            foreach (var property in data.EnumerateObject())
            {
                receipts[property.Name] = new ExpoPushReceipt(
                    ReadString(property.Value, "status") ?? "error",
                    ReadDetailsError(property.Value),
                    ReadString(property.Value, "message"));
            }
        }

        return receipts;
    }

    private async Task<JsonDocument> PostAsync(
        string path,
        HttpContent content,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, path) { Content = content };

        var accessToken = options.Value.AccessToken;
        if (!string.IsNullOrWhiteSpace(accessToken))
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        }

        HttpResponseMessage response;
        try
        {
            response = await httpClient.SendAsync(request, HttpCompletionOption.ResponseContentRead, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (TaskCanceledException ex)
        {
            throw new ExpoPushException("Expo push request timed out.", isRetryable: true, ex);
        }
        catch (HttpRequestException ex)
        {
            throw new ExpoPushException("Expo push request failed due to a network error.", isRetryable: true, ex);
        }

        using (response)
        {
            if (!response.IsSuccessStatusCode)
            {
                var status = (int)response.StatusCode;
                // Never log request bodies or tokens: only the status code.
                logger.LogWarning("Expo push API responded with HTTP {StatusCode}.", status);

                // 429/5xx are transient; 401/403 are operator-fixable credential problems (keep retrying).
                var retryable = response.StatusCode == HttpStatusCode.TooManyRequests ||
                                status >= 500 ||
                                response.StatusCode is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden or HttpStatusCode.RequestTimeout;

                throw new ExpoPushException($"Expo push API returned HTTP {status}.", retryable);
            }

            try
            {
                var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                return await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            }
            catch (JsonException ex)
            {
                throw new ExpoPushException("Expo push API returned malformed JSON.", isRetryable: true, ex);
            }
        }
    }

    private static string? ReadString(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object &&
        element.TryGetProperty(name, out var value) &&
        value.ValueKind == JsonValueKind.String
            ? value.GetString()
            : null;

    private static string? ReadDetailsError(JsonElement element) =>
        element.ValueKind == JsonValueKind.Object &&
        element.TryGetProperty("details", out var details) &&
        details.ValueKind == JsonValueKind.Object
            ? ReadString(details, "error")
            : null;
}
