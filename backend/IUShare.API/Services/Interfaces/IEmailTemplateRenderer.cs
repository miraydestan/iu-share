namespace IUShare.API.Services.Interfaces;

public sealed record RenderedEmailTemplate(
    string Subject,
    string HtmlBody,
    string PlainTextBody);

public interface IEmailTemplateRenderer
{
    RenderedEmailTemplate RenderEmailVerification(
        string fullName,
        string verificationCode,
        int expirationMinutes);

    RenderedEmailTemplate RenderPasswordReset(
        string fullName,
        string resetCode,
        int expirationMinutes);
}
