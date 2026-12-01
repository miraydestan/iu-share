using System.Collections.Concurrent;
using System.Text.RegularExpressions;
using IUShare.API.Services.Interfaces;

namespace IUShare.Tests.Infrastructure;

public sealed partial class FakeEmailSender : IEmailSender
{
    private readonly ConcurrentQueue<EmailMessage> _sentMessages = new();
    private readonly ConcurrentQueue<EmailMessage> _failedMessages = new();

    public bool SimulateFailure { get; set; }

    public IReadOnlyList<EmailMessage> SentMessages => _sentMessages.ToArray();

    public IReadOnlyList<EmailMessage> FailedMessages => _failedMessages.ToArray();

    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        if (SimulateFailure)
        {
            _failedMessages.Enqueue(message);
            throw new InvalidOperationException("Simulated SMTP transport failure.");
        }

        _sentMessages.Enqueue(message);
        return Task.CompletedTask;
    }

    public string ExtractLatestFailedSixDigitCode(string email)
    {
        var latest = _failedMessages
            .Reverse()
            .FirstOrDefault(m => string.Equals(m.ToEmail, email, StringComparison.OrdinalIgnoreCase))
            ?? throw new InvalidOperationException($"No failed email attempt was captured for '{email}'.");

        var match = SixDigitCodeRegex().Match(latest.PlainTextBody);
        if (!match.Success)
        {
            throw new InvalidOperationException($"Could not extract a 6-digit code from failed email body for '{email}'.");
        }

        return match.Value;
    }

    public EmailMessage? GetLatestFor(string email) =>
        _sentMessages
            .Reverse()
            .FirstOrDefault(m => string.Equals(m.ToEmail, email, StringComparison.OrdinalIgnoreCase));

    public IReadOnlyList<EmailMessage> GetAllFor(string email) =>
        _sentMessages
            .Where(m => string.Equals(m.ToEmail, email, StringComparison.OrdinalIgnoreCase))
            .ToArray();

    public string ExtractLatestSixDigitCode(string email)
    {
        var latest = GetLatestFor(email)
            ?? throw new InvalidOperationException($"No email was captured for '{email}'.");

        var match = SixDigitCodeRegex().Match(latest.PlainTextBody);
        if (!match.Success)
        {
            throw new InvalidOperationException($"Could not extract a 6-digit code from email body for '{email}'.");
        }

        return match.Value;
    }

    public void Clear()
    {
        while (_sentMessages.TryDequeue(out _))
        {
        }

        while (_failedMessages.TryDequeue(out _))
        {
        }
    }

    [GeneratedRegex(@"\b\d{6}\b")]
    private static partial Regex SixDigitCodeRegex();
}
