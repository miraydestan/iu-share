namespace IUShare.API.Options;

public enum SmtpSecurityMode
{
    None,
    StartTls,
    SslOnConnect
}

public sealed class EmailOptions
{
    public const string SectionName = "Email";

    public const string ConsoleProvider = "Console";
    public const string SmtpProvider = "Smtp";

    /// <summary>
    /// Email delivery provider: "Console" (Development/Testing only) or "Smtp".
    /// </summary>
    public string Provider { get; set; } = ConsoleProvider;

    public string FromAddress { get; set; } = "noreply@iushare.local";

    public string FromName { get; set; } = "Vefalaş";

    public string? SmtpHost { get; set; }

    public int SmtpPort { get; set; } = 587;

    /// <summary>
    /// SMTP transport security mode: StartTls (port 587), SslOnConnect (implicit TLS, port 465),
    /// or None (permitted only in Development/Testing).
    /// </summary>
    public SmtpSecurityMode SecurityMode { get; set; } = SmtpSecurityMode.StartTls;

    public string? Username { get; set; }

    /// <summary>
    /// SMTP password supplied via .NET User Secrets or a secret manager reference
    /// (e.g., Azure Container Apps secretRef). Never hardcode in appsettings or plain-text env vars.
    /// </summary>
    public string? Password { get; set; }

    public int TimeoutSeconds { get; set; } = 30;
}
