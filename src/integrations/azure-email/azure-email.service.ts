import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailClient } from '@azure/communication-email';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  body: string;
  isHtml?: boolean;
  from?: string;
}

/**
 * Azure Communication Services Email Service
 *
 * Strategy: Always send real emails when AZURE_COMMUNICATION_CONNECTION_STRING is configured.
 * Falls back to console logging only when no connection string is provided (local dev without Azure).
 *
 * Best practices:
 * - Connection string stored in Azure Key Vault, injected via K8s secrets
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

  constructor(private readonly configService: ConfigService) {
    this.defaultSender =
      this.configService.get<string>('AZURE_EMAIL_SENDER') || 'DoNotReply@powervision.com';

    if (this.defaultSender === 'DoNotReply@powervision.com') {
      this.logger.warn('AZURE_EMAIL_SENDER not configured — using hardcoded fallback');
    }

    const connectionString = this.configService.get<string>('azure.communication.connectionString');
    if (connectionString) {
      this.emailClient = new EmailClient(connectionString);
      this.logger.log('Connected to Azure Communication Services (Email)');
    } else {
      this.logger.warn(
        'AZURE_COMMUNICATION_CONNECTION_STRING not set — Email will be logged to console only',
      );
    }
  }

  /**
   * Send email via Azure Communication Services.
   * Falls back to console logging when no connection string is configured.
   */
  async sendEmail(options: SendEmailOptions): Promise<void> {
    const recipients = Array.isArray(options.to) ? options.to : [options.to];

    if (!this.emailClient) {
      this.logger.log('=== EMAIL (CONSOLE FALLBACK — no connection string) ===');
      this.logger.log(`To: ${recipients.join(', ')}`);
      this.logger.log(`From: ${options.from || this.defaultSender}`);
      this.logger.log(`Subject: ${options.subject}`);
      this.logger.log(`Body (${options.isHtml ? 'HTML' : 'TEXT'}):`);
      this.logger.log(options.body.substring(0, 200));
      this.logger.log('========================');
      return;
    }

    const message = {
      senderAddress: options.from || this.defaultSender,
      content: {
        subject: options.subject,
        ...(options.isHtml ? { html: options.body } : { plainText: options.body }),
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

      this.logger.log(`Email sent to ${recipients.join(', ')} — status: ${result.status}`);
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
   * Send password reset email
   */
  async sendPasswordResetEmail(email: string, resetToken: string): Promise<void> {
    const resetLink = `${this.configService.get('app.url')}/reset-password?token=${resetToken}`;
    await this.sendEmail({
      to: email,
      subject: 'Password Reset Request',
      body: `<p>Click the link below to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you didn't request this, please ignore this email.</p>`,
      isHtml: true,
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
