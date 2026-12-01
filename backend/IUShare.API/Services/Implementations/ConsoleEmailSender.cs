using IUShare.API.Services.Interfaces;

namespace IUShare.API.Services.Implementations;

/// <summary>
/// Development/Testing-only email sender. Refuses to execute outside Development or Testing.
/// Never logs OTPs or email bodies outside Development.
/// </summary>
public sealed class ConsoleEmailSender(
    IHostEnvironment hostEnvironment,
    ILogger<ConsoleEmailSender> logger) : IEmailSender
{
    public Task SendAsync(EmailMessage message, CancellationToken cancellationToken = default)
    {
        if (!hostEnvironment.IsDevelopment() && !hostEnvironment.IsEnvironment("Testing"))
        {
            throw new InvalidOperationException(
                "ConsoleEmailSender cannot be used outside Development and Testing environments.");
        }

        if (hostEnvironment.IsDevelopment())
        {
            logger.LogInformation(
                "[DEV EMAIL INSPECTOR] To: {Recipient} | Subject: {Subject}{NewLine}{PlainTextBody}",
                message.ToEmail,
                message.Subject,
                Environment.NewLine,
                message.PlainTextBody);
        }
        else
        {
            logger.LogInformation(
                "[TEST EMAIL] Email '{Subject}' queued for domain '{RecipientDomain}'.",
                message.Subject,
                ExtractDomain(message.ToEmail));
        }

        return Task.CompletedTask;
    }

    private static string ExtractDomain(string email)
    {
        var atIndex = email.LastIndexOf('@');
        return atIndex >= 0 && atIndex < email.Length - 1
            ? email[(atIndex + 1)..]
            : "unknown";
    }
}
