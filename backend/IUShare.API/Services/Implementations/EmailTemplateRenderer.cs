using System.Text.Encodings.Web;
using IUShare.API.Services.Interfaces;

namespace IUShare.API.Services.Implementations;

public sealed class EmailTemplateRenderer : IEmailTemplateRenderer
{
    public RenderedEmailTemplate RenderEmailVerification(
        string fullName,
        string verificationCode,
        int expirationMinutes)
    {
        var safeName = HtmlEncoder.Default.Encode(string.IsNullOrWhiteSpace(fullName) ? "Vefalaş Öğrencisi" : fullName.Trim());
        var safeCode = HtmlEncoder.Default.Encode(verificationCode);
        var plainName = string.IsNullOrWhiteSpace(fullName) ? "Vefalaş Öğrencisi" : fullName.Trim();

        const string subject = "Vefalaş — Verify Your Istanbul University Email";

        var htmlBody = $"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1.0" />
              <title>{subject}</title>
            </head>
            <body style="margin:0;padding:0;background-color:#FAF6EF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F3A5F;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="100%" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;border:1px solid #E5DDD0;overflow:hidden;">
                      <tr>
                        <td style="background-color:#1F3A5F;padding:24px 32px;text-align:left;">
                          <div style="font-size:12px;letter-spacing:1.2px;font-weight:700;color:#E5DDD0;text-transform:uppercase;">Al, Sat, Paylaş. Kampüste buluş.</div>
                          <div style="font-size:26px;font-weight:800;color:#FAF6EF;margin-top:4px;">Vefa<span style="color:#F2994A;">laş</span></div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:32px;">
                          <h1 style="margin:0 0 12px 0;font-size:20px;color:#1F3A5F;">Verify your university email</h1>
                          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                            Hello {safeName},
                          </p>
                          <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
                            Enter the one-time verification code below in the Vefalaş mobile app to confirm ownership of your Istanbul University email address:
                          </p>
                          <div style="background-color:#FAF6EF;border:1px solid #E5DDD0;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px 0;">
                            <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1F3A5F;font-family:'Courier New',Courier,monospace;">{safeCode}</span>
                          </div>
                          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#475569;">
                            This code expires in <strong>{expirationMinutes} minutes</strong> and can only be used once.
                          </p>
                          <div style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:14px 16px;font-size:13px;line-height:1.5;color:#991B1B;">
                            <strong>Security notice:</strong> Never share this code with anyone. If you did not create a Vefalaş account, you can safely ignore this email.
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td style="background-color:#FAF6EF;padding:16px 32px;border-top:1px solid #E5DDD0;font-size:12px;color:#64748B;">
                          Vefalaş — Automated security notification. Please do not reply to this message.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;

        var plainTextBody = $"""
            Vefalaş — Verify Your Istanbul University Email

            Hello {plainName},

            Use the one-time verification code below in the Vefalaş app to confirm your Istanbul University email address:

                {verificationCode}

            This code expires in {expirationMinutes} minutes and can only be used once.

            Security notice: Never share this code with anyone. If you did not register for Vefalaş, you can safely ignore this email.
            """;

        return new RenderedEmailTemplate(subject, htmlBody, plainTextBody);
    }

    public RenderedEmailTemplate RenderPasswordReset(
        string fullName,
        string resetCode,
        int expirationMinutes)
    {
        var safeName = HtmlEncoder.Default.Encode(string.IsNullOrWhiteSpace(fullName) ? "Vefalaş Kullanıcısı" : fullName.Trim());
        var safeCode = HtmlEncoder.Default.Encode(resetCode);
        var plainName = string.IsNullOrWhiteSpace(fullName) ? "Vefalaş Kullanıcısı" : fullName.Trim();

        const string subject = "Vefalaş — Password Reset Code";

        var htmlBody = $"""
            <!DOCTYPE html>
            <html lang="en">
            <head>
              <meta charset="utf-8" />
              <meta name="viewport" content="width=device-width, initial-scale=1.0" />
              <title>{subject}</title>
            </head>
            <body style="margin:0;padding:0;background-color:#FAF6EF;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1F3A5F;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
                <tr>
                  <td align="center">
                    <table role="presentation" width="100%" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;border:1px solid #E5DDD0;overflow:hidden;">
                      <tr>
                        <td style="background-color:#1F3A5F;padding:24px 32px;text-align:left;">
                          <div style="font-size:12px;letter-spacing:1.2px;font-weight:700;color:#E5DDD0;text-transform:uppercase;">Al, Sat, Paylaş. Kampüste buluş.</div>
                          <div style="font-size:26px;font-weight:800;color:#FAF6EF;margin-top:4px;">Vefa<span style="color:#F2994A;">laş</span></div>
                        </td>
                      </tr>
                      <tr>
                        <td style="padding:32px;">
                          <h1 style="margin:0 0 12px 0;font-size:20px;color:#1F3A5F;">Reset your Vefalaş password</h1>
                          <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                            Hello {safeName},
                          </p>
                          <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
                            We received a request to reset your Vefalaş password. Enter the one-time code below in the app to choose a new password:
                          </p>
                          <div style="background-color:#FAF6EF;border:1px solid #E5DDD0;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px 0;">
                            <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#1F3A5F;font-family:'Courier New',Courier,monospace;">{safeCode}</span>
                          </div>
                          <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#475569;">
                            This code expires in <strong>{expirationMinutes} minutes</strong> and can only be used once. After resetting your password, all existing sessions will be signed out.
                          </p>
                          <div style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:14px 16px;font-size:13px;line-height:1.5;color:#991B1B;">
                            <strong>Security notice:</strong> If you did not request a password reset, ignore this email and consider securing your university email account. Never share this code with anyone.
                          </div>
                        </td>
                      </tr>
                      <tr>
                        <td style="background-color:#FAF6EF;padding:16px 32px;border-top:1px solid #E5DDD0;font-size:12px;color:#64748B;">
                          Vefalaş — Automated security notification. Please do not reply to this message.
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </body>
            </html>
            """;

        var plainTextBody = $"""
            Vefalaş — Password Reset Code

            Hello {plainName},

            We received a request to reset your Vefalaş password. Enter this one-time code in the app to choose a new password:

                {resetCode}

            This code expires in {expirationMinutes} minutes and can only be used once. After resetting your password, all active sessions will be revoked.

            Security notice: If you did not request a password reset, you can safely ignore this email. Never share this code with anyone.
            """;

        return new RenderedEmailTemplate(subject, htmlBody, plainTextBody);
    }
}
