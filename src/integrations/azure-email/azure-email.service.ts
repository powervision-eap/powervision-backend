import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailClient } from '@azure/communication-email';
import { DefaultAzureCredential } from '@azure/identity';
import { EmailTemplatesService } from '@/modules/email-templates/email-templates.service';

/**
 * Minimal hardcoded fallback used when the PASSWORD_RESET template is missing
 * from the database (e.g. db:seed not yet run in a new environment).
 * Contains all required variables: {{resetLink}}, {{expiresIn}}, {{recipientEmail}}.
 */
const FALLBACK_PASSWORD_RESET_HTML = `
<p>A password reset was requested for your PowerVision account (<strong>{{recipientEmail}}</strong>).</p>
<p><a href="{{resetLink}}">Click here to reset your password</a> — this link expires in <strong>{{expiresIn}}</strong>.</p>
<p>If you did not request this, please ignore this email.</p>
`;
const FALLBACK_PASSWORD_RESET_SUBJECT = 'Reset Your PowerVision Password';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  body: string;
  isHtml?: boolean;
  plainText?: string;
  from?: string;
}

/**
 * Azure Communication Services Email Service
 *
 * ✅ Azure MCP Best Practice: Managed Identity authentication (preferred)
 * Auth priority:
 *   1. AZURE_COMMUNICATION_ENDPOINT + DefaultAzureCredential (Managed Identity — preferred)
 *   2. AZURE_COMMUNICATION_CONNECTION_STRING (AccessKey fallback — local dev without Managed Identity)
 *
 * Required RBAC: Communication Services Email Sender on the ACS resource
 * Grant: az role assignment create --role "Communication Services Email Sender" \
 *          --assignee <workload-identity-client-id> --scope <communication-service-id>
 *
 * Other practices:
 * - Sender address uses Azure-managed domain (*.azurecomm.net) for dev
 * - Production will use custom verified domain (powervision.com)
 * - 30-second timeouts on both beginSend and pollUntilDone
 * - Dead-letter queue via BullMQ for failed deliveries
 */
@Injectable()
export class AzureEmailService {
  private readonly logger = new Logger(AzureEmailService.name);
  private emailClient: EmailClient | null = null;
  private readonly defaultSender: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly emailTemplatesService: EmailTemplatesService,
  ) {
    const configuredSender = this.configService.get<string>('azure.emailSender');
    this.defaultSender = configuredSender || 'DoNotReply@powervision.com';

    if (!configuredSender) {
      // No sender configured — using hardcoded fallback.
      // In production this is a fatal misconfiguration: real emails would come from
      // an unverified address and may be rejected by ACS.
      const nodeEnv = this.configService.get<string>('app.nodeEnv');
      if (nodeEnv === 'production') {
        throw new Error(
          'azure.emailSender config MUST be set in production — refusing hardcoded fallback',
        );
      }
      this.logger.warn('azure.emailSender config not set — using hardcoded fallback (dev only)');
    }

    // ✅ Priority 1: Managed Identity via endpoint URL (best practice)
    const endpoint = this.configService.get<string>('azure.communication.endpoint');
    if (endpoint) {
      this.emailClient = new EmailClient(endpoint, new DefaultAzureCredential());
      this.logger.log('Connected to Azure Communication Services (Email) via Managed Identity');
      return;
    }

    // ⚠️ Fallback: AccessKey via connection string (local dev / legacy environments)
    const connectionString = this.configService.get<string>('azure.communication.connectionString');
    if (connectionString) {
      this.emailClient = new EmailClient(connectionString);
      this.logger.warn(
        'ACS Email using AccessKey (connection string) — migrate to Managed Identity via AZURE_COMMUNICATION_ENDPOINT',
      );
    } else {
      this.logger.warn(
        'Neither AZURE_COMMUNICATION_ENDPOINT nor AZURE_COMMUNICATION_CONNECTION_STRING set — Email will be logged to console only',
      );
    }
  }

  /**
   * Mask an email address for safe logging — never log PII in plaintext.
   * e.g. "john.doe@example.com" → "j***@e***.com"
   */
  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) return '***';
    const [domainName, ...tldParts] = domain.split('.');
    const maskedLocal = local.charAt(0) + '***';
    const maskedDomain = (domainName.charAt(0) || '') + '***';
    return `${maskedLocal}@${maskedDomain}.${tldParts.join('.')}`;
  }

  /**
   * Send email via Azure Communication Services.
   * Falls back to console logging when no connection string is configured.
   */
  async sendEmail(options: SendEmailOptions): Promise<void> {
    const recipients = Array.isArray(options.to) ? options.to : [options.to];
    const maskedRecipients = recipients.map((r) => this.maskEmail(r));

    if (!this.emailClient) {
      this.logger.log('=== EMAIL (CONSOLE FALLBACK — no connection string) ===');
      this.logger.log(`To: ${maskedRecipients.join(', ')}`);
      this.logger.log(`From: ${options.from || this.defaultSender}`);
      this.logger.log(`Subject: ${options.subject}`);
      if (options.plainText && options.isHtml) {
        this.logger.log(`Body (HTML + PLAINTEXT):`);
        this.logger.log(options.body.substring(0, 200));
        this.logger.log(`Plain text: ${options.plainText.substring(0, 200)}`);
      } else {
        this.logger.log(`Body (${options.isHtml ? 'HTML' : 'TEXT'}):`);
        this.logger.log(options.body.substring(0, 200));
      }
      this.logger.log('========================');
      return;
    }

    const message = {
      senderAddress: options.from || this.defaultSender,
      content: {
        subject: options.subject,
        ...(options.plainText && options.isHtml
          ? { html: options.body, plainText: options.plainText }
          : options.isHtml
            ? { html: options.body }
            : { plainText: options.body }),
      },
      recipients: {
        to: recipients.map((address) => ({ address })),
      },
    };

    let beginSendTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      // Add 30-second timeout to beginSend itself
      const beginSendTimeout = new Promise<never>((_, reject) => {
        beginSendTimer = setTimeout(
          () => reject(new Error('Email beginSend timed out after 30 seconds')),
          30000,
        );
      });

      const poller = await Promise.race([this.emailClient.beginSend(message), beginSendTimeout]);

      // Add 30-second timeout to pollUntilDone
      const pollTimeout = new Promise<never>((_, reject) => {
        pollTimer = setTimeout(
          () => reject(new Error('Email pollUntilDone timed out after 30 seconds')),
          30000,
        );
      });

      const result = await Promise.race([poller.pollUntilDone(), pollTimeout]);

      this.logger.log(`Email sent to ${maskedRecipients.join(', ')} — status: ${result.status}`);
    } catch (error) {
      this.logger.error(`Failed to send email: ${(error as Error).message}`);
      throw error;
    } finally {
      clearTimeout(beginSendTimer);
      clearTimeout(pollTimer);
    }
  }

  /**
   * Send welcome email to new user
   */
  async sendWelcomeEmail(email: string, firstName: string): Promise<void> {
    await this.sendEmail({
      to: email,
      subject: 'Welcome to PowerVision EAP',
      body: `<p>Hello ${firstName},</p><p>Welcome to PowerVision! Your account has been created.</p><p>Best regards,<br>The PowerVision Team</p>`,
      isHtml: true,
    });
  }

  /**
   * Send password reset email using branded template
   */
  async sendPasswordResetEmail(email: string, resetToken: string): Promise<void> {
    // Use FRONTEND_URL so the link opens in the browser, not the backend cluster URL.
    const frontendUrl = this.configService.get<string>('app.frontendUrl');
    const resetUrl = `${frontendUrl}/reset-password?token=${resetToken}`;

    const variables = {
      resetLink: resetUrl,
      expiresIn: '1 hour',
      recipientEmail: email,
    };

    // Fetch and render the PASSWORD_RESET template; fall back to hardcoded HTML
    // if the template is missing (e.g. db:seed not yet run in a new environment).
    let renderedHtml: string;
    let subject: string;
    let renderedText: string | null = null;

    try {
      const template = await this.emailTemplatesService.findByCode('PASSWORD_RESET');
      renderedHtml = this.emailTemplatesService.renderTemplate(template.bodyHtml, variables);
      subject = template.subject;
      renderedText = template.bodyText
        ? this.emailTemplatesService.renderTemplate(template.bodyText, variables)
        : null;
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.logger.warn(
          'PASSWORD_RESET template not found — using hardcoded fallback. Run db:seed to restore.',
        );
        renderedHtml = this.emailTemplatesService.renderTemplate(
          FALLBACK_PASSWORD_RESET_HTML,
          variables,
        );
        subject = FALLBACK_PASSWORD_RESET_SUBJECT;
      } else {
        this.logger.error(
          `Unexpected error fetching PASSWORD_RESET template: ${(error as Error).message}`,
        );
        throw error;
      }
    }

    await this.sendEmail({
      to: email,
      subject,
      body: renderedHtml,
      isHtml: true,
      plainText: renderedText || undefined,
    });
  }

  /**
   * Send from a handlebars-rendered template
   */
  async sendFromTemplate(
    to: string,
    subject: string,
    htmlContent: string,
    _textContent?: string,
  ): Promise<void> {
    await this.sendEmail({
      to,
      subject,
      body: htmlContent,
      isHtml: true,
    });
  }
}
