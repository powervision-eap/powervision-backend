-- TC-2.2 live DB patch: OTP email template subjects + branded HTML
-- Run once on each environment after deploying TC-2.2 backend changes.
-- Safe to re-run — only touches OTP_LOGIN and OTP_PASSWORD_RESET templates.
--
-- How to run (when AKS is running):
--   kubectl exec -n powervision deployment/backend -- --     sh -c 'psql "$DATABASE_URL" -f /dev/stdin' < scripts/patches/tc-2.2-otp-email-templates.sql
--
-- Or via Admin UI: Settings → Email Templates → edit OTP_LOGIN / OTP_PASSWORD_RESET

BEGIN;

UPDATE email_templates
SET
  subject    = 'Your Login Verification Code',
  body_html  = '<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Login Verification Code</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .code-label { font-size: 15px; color: #525252; margin: 0 0 16px 0; }
    .otp-code { font-size: 40px; font-weight: 700; letter-spacing: 10px; color: #1B7B3D; font-family: "Courier New", monospace; margin: 0 0 24px 0; }
    .expiry-notice { background-color: #ECFDF3; border-left: 4px solid #1B7B3D; padding: 16px; margin: 0 0 24px 0; border-radius: 4px; }
    .expiry-notice p { margin: 0; font-size: 14px; color: #525252; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
      .otp-code { font-size: 32px; letter-spacing: 6px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.</p>
            </td>
          </tr>
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          <tr>
            <td class="body-content">
              <p class="code-label">Your one-time login code is:</p>
              <p class="otp-code">{{otpCode}}</p>
              <div class="expiry-notice">
                <p><strong>⏱ This code expires in 5 minutes.</strong> Do not share it with anyone.</p>
              </div>
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If you did not attempt to log in, please ignore this email. Contact support if you have concerns about your account security.
              </p>
            </td>
          </tr>
          <tr>
            <td class="footer">
              <p>This is an automated message from PowerVision EAP. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>',
  body_text  = 'Your one-time login code is: {{otpCode}}. This code expires in 5 minutes. Do not share this code with anyone.',
  updated_at = NOW()
WHERE code = 'OTP_LOGIN'
  AND deleted_at IS NULL;

UPDATE email_templates
SET
  subject    = 'Your Password Reset Code',
  body_html  = '<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Password Reset Code</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .code-label { font-size: 15px; color: #525252; margin: 0 0 16px 0; }
    .otp-code { font-size: 40px; font-weight: 700; letter-spacing: 10px; color: #1B7B3D; font-family: "Courier New", monospace; margin: 0 0 24px 0; }
    .expiry-notice { background-color: #ECFDF3; border-left: 4px solid #1B7B3D; padding: 16px; margin: 0 0 24px 0; border-radius: 4px; }
    .expiry-notice p { margin: 0; font-size: 14px; color: #525252; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
      .otp-code { font-size: 32px; letter-spacing: 6px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.</p>
            </td>
          </tr>
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          <tr>
            <td class="body-content">
              <p class="code-label">Your password reset verification code is:</p>
              <p class="otp-code">{{otpCode}}</p>
              <div class="expiry-notice">
                <p><strong>⏱ This code expires in 5 minutes.</strong> Do not share it with anyone.</p>
              </div>
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If you did not request a password reset, please ignore this email. Contact support if you have concerns about your account security.
              </p>
            </td>
          </tr>
          <tr>
            <td class="footer">
              <p>This is an automated message from PowerVision EAP. Please do not reply to this email.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>',
  body_text  = 'Your password reset code is: {{otpCode}}. This code expires in 5 minutes. If you did not request a password reset, please ignore this email.',
  updated_at = NOW()
WHERE code = 'OTP_PASSWORD_RESET'
  AND deleted_at IS NULL;

-- Verify
SELECT code, subject, LEFT(body_html, 80) AS body_preview, updated_at
FROM email_templates
WHERE code IN ('OTP_LOGIN', 'OTP_PASSWORD_RESET')
ORDER BY code;

COMMIT;
