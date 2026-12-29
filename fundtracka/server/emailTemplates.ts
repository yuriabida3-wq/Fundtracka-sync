export interface OtpEmailTemplateInput {
  code: string;
  expiresMinutes?: number;
  recipientEmail?: string;
  supportEmail?: string;
  appUrl?: string;
}

export interface EmailTemplateOutput {
  subject: string;
  text: string;
  html: string;
}

export function escapeHtml(input: string): string {
  return String(input)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildOtpEmailTemplate({
  code,
  expiresMinutes = 10,
  recipientEmail,
  supportEmail = 'support@fundtracka.store',
  appUrl = 'https://fundtracka.store',
}: OtpEmailTemplateInput): EmailTemplateOutput {
  const safeCode = escapeHtml(code.trim());
  const safeEmail = recipientEmail ? escapeHtml(recipientEmail.trim().toLowerCase()) : '';
  const safeSupport = escapeHtml(supportEmail.trim() || 'support@fundtracka.store');
  const safeAppUrl = /^https?:\/\//i.test(appUrl.trim()) ? escapeHtml(appUrl.trim().replace(/\/+$/, '')) : 'https://fundtracka.store';
  const safeExpiry = Math.max(1, Math.round(expiresMinutes));
  const year = new Date().getUTCFullYear();

  const subject = `${code.trim()} is your FundTracka verification code`;

  const preheader = `Use code ${code.trim()} to verify your FundTracka email address. It expires in ${safeExpiry} minutes.`;

  const text = [
    'FundTracka — Email Verification',
    '',
    recipientEmail ? `Hello (${recipientEmail.trim().toLowerCase()}),` : 'Hello,',
    '',
    `Your verification code is: ${code.trim()}`,
    '',
    `Enter this 6-digit code in the registration screen to finish setting up your FundTracka account.`,
    `This code expires in ${safeExpiry} minutes and can only be used once.`,
    '',
    `Didn't request this? You can safely ignore this email — no account will be created without this code.`,
    '',
    `Need help? Contact ${supportEmail.trim() || 'support@fundtracka.store'}`,
    `FundTracka · ${appUrl.trim().replace(/\/+$/, '') || 'https://fundtracka.store'}`,
  ].join('\n');

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>${escapeHtml(subject)}</title>
  <style type="text/css">
    @media only screen and (max-width: 480px) {
      .ft-outer { padding: 16px 8px !important; }
      .ft-pad { padding-left: 20px !important; padding-right: 20px !important; }
      .ft-code { font-size: 28px !important; letter-spacing: 0.16em !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <!-- Hidden preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">
    ${escapeHtml(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;
  </div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="ft-outer" style="background-color:#F1F5F9;padding:28px 10px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background-color:#FFFFFF;border-radius:20px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 8px 28px rgba(11,16,38,0.06);">
          <!-- Top Brand Accent Strip -->
          <tr>
            <td style="height:5px;background-color:#2563EB;background-image:linear-gradient(90deg,#2563EB 0%,#0D9488 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td class="ft-pad" style="background-color:#0B1026;padding:22px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td valign="middle" style="width:40px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" valign="middle" style="width:36px;height:36px;border-radius:10px;background-color:#2563EB;background-image:linear-gradient(135deg,#2563EB 0%,#0D9488 100%);color:#FFFFFF;font-size:19px;font-weight:800;line-height:36px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
                          F
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td valign="middle" style="padding-left:12px;">
                    <div style="font-size:19px;font-weight:800;color:#FFFFFF;letter-spacing:-0.02em;line-height:1.15;">
                      Fund<span style="color:#2DD4BF;">Tracka</span>
                    </div>
                    <div style="font-size:11px;font-weight:600;color:#94A3B8;letter-spacing:0.06em;text-transform:uppercase;margin-top:2px;">
                      Account Verification
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="ft-pad" style="padding:28px 24px 22px 24px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:800;color:#0B1026;letter-spacing:-0.02em;line-height:1.25;">
                Verify your email address
              </h1>
              <p style="margin:0 0 22px 0;font-size:15px;color:#475569;line-height:1.6;word-break:break-word;">
                ${safeEmail ? `Enter the 6-digit code below to confirm <strong style="color:#0B1026;">${safeEmail}</strong> and finish setting up your FundTracka page.` : 'Enter the 6-digit code below to confirm your email address and finish setting up your FundTracka page.'}
              </p>

              <!-- OTP Code Box -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px 0;">
                <tr>
                  <td align="center" style="background-color:#F8FAFC;border:1.5px solid #CBD5E1;border-radius:16px;padding:20px 12px;">
                    <div style="font-size:11px;font-weight:700;color:#2563EB;text-transform:uppercase;letter-spacing:0.12em;margin-bottom:8px;">
                      Your one-time code
                    </div>
                    <div class="ft-code" aria-label="${safeCode}" style="font-family:'IBM Plex Mono','SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:30px;font-weight:800;color:#0B1026;letter-spacing:0.14em;line-height:1.2;white-space:nowrap;user-select:all;-webkit-user-select:all;">
                      ${safeCode}
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Expiry Callout -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px 0;">
                <tr>
                  <td style="background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:12px;padding:12px 16px;">
                    <p style="margin:0;font-size:13px;color:#065F46;line-height:1.5;">
                      <strong>Expires in ${safeExpiry} minutes.</strong> Keep this code private &mdash; our team will never ask you to share it over WhatsApp or phone.
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Security Disclaimer -->
              <p style="margin:0;font-size:13px;color:#64748B;line-height:1.55;">
                Didn&rsquo;t try to create a FundTracka account? You can safely ignore this email. No account can be registered without this verification code.
              </p>
            </td>
          </tr>

          <!-- Footer Divider -->
          <tr>
            <td class="ft-pad" style="padding:0 24px;">
              <div style="height:1px;background-color:#E2E8F0;font-size:0;line-height:0;">&nbsp;</div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="ft-pad" style="padding:18px 24px 24px 24px;">
              <p style="margin:0 0 6px 0;font-size:12px;color:#64748B;line-height:1.5;">
                Need help getting set up? Reply or contact us at
                <a href="mailto:${safeSupport}" style="color:#2563EB;font-weight:600;text-decoration:none;">${safeSupport}</a>
              </p>
              <p style="margin:0;font-size:11px;color:#94A3B8;line-height:1.5;">
                &copy; ${year} FundTracka &middot;
                <a href="${safeAppUrl}" style="color:#94A3B8;text-decoration:none;">${safeAppUrl.replace(/^https?:\/\//i, '')}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}
