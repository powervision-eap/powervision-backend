import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueueServiceClient } from '@azure/storage-queue';

/**
 * Dead letter service - Captures failed BullMQ jobs after all retries exhausted
 * DEV: Logs failures to console
 * PROD: Sends to Azure Queue Storage for monitoring and manual retry
 */
@Injectable()
export class DeadLetterService implements OnModuleInit {
  private readonly logger = new Logger(DeadLetterService.name);
  private readonly isDevelopment: boolean;
  private queueServiceClient: QueueServiceClient | null = null;
  private readonly queueName = 'dead-letters';

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('app.nodeEnv') !== 'production';

    if (!this.isDevelopment) {
      const connectionString = this.configService.get<string>('AZURE_QUEUE_CONNECTION_STRING');
      if (connectionString) {
        this.queueServiceClient = QueueServiceClient.fromConnectionString(connectionString);
        this.logger.log('Connected to Azure Queue Storage (dead-letter)');
      } else {
        this.logger.warn('AZURE_QUEUE_CONNECTION_STRING not set — dead-letter logging only');
      }
    } else {
      this.logger.log('Running in development mode (console logging)');
    }
  }

  async onModuleInit() {
    if (this.queueServiceClient) {
      try {
        await this.initializeQueue();
      } catch (error) {
        this.logger.error(
          `Failed to initialize dead-letter queue on module init: ${(error as Error).message}`,
        );
      }
    }
  }

  private async initializeQueue() {
    if (!this.queueServiceClient) return;
    try {
      const queueClient = this.queueServiceClient.getQueueClient(this.queueName);
      await queueClient.createIfNotExists();
      this.logger.log('Dead-letter queue initialized');
    } catch (error) {
      this.logger.error(`Failed to create dead-letter queue: ${(error as Error).message}`);
      // Don't throw — graceful degradation (log-only mode)
    }
  }

  /**
   * Send a failed job to the dead-letter queue
   */
  async sendToDeadLetter(
    queueName: string,
    jobId: string,
    data: unknown,
    errorMessage: string,
  ): Promise<void> {
    const deadLetterMessage = {
      queueName,
      jobId,
      data: this.sanitizeData(data), // Sanitize PII before sending
      errorMessage,
      failedAt: new Date().toISOString(),
    };

    // Always log
    this.logger.error(`Dead letter: queue=${queueName} jobId=${jobId} error=${errorMessage}`);

    if (this.isDevelopment || !this.queueServiceClient) {
      this.logger.debug('Dead letter message (dev):', JSON.stringify(deadLetterMessage));
      return;
    }

    try {
      const queueClient = this.queueServiceClient.getQueueClient(this.queueName);
      const encoded = Buffer.from(JSON.stringify(deadLetterMessage)).toString('base64');
      await queueClient.sendMessage(encoded);
      this.logger.log(`Dead letter sent to Azure Queue: ${queueName}/${jobId}`);
    } catch (error) {
      this.logger.error(`Failed to send dead letter: ${(error as Error).message}`);
    }
  }

  /**
   * Sanitize PII from data before sending to dead-letter queue
   * HIPAA/GDPR compliance requirement
   */
  private sanitizeData(data: unknown): unknown {
    if (data === null || data === undefined) {
      return data;
    }

    if (typeof data !== 'object') {
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item) => this.sanitizeData(item));
    }

    const sanitized: Record<string, unknown> = {};
    const piiFields = [
      'password',
      'passwordHash',
      'ssn',
      'phone',
      'phoneNumber',
      'firstName',
      'lastName',
      'dateOfBirth',
      'address',
    ];

    /** Fields whose string values may embed secrets (e.g. rendered HTML with temp passwords). */
    const htmlBodyFields = ['htmlcontent', 'bodycontent', 'body', 'html'];

    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();

      // Remove password fields entirely
      if (lowerKey.includes('password')) {
        sanitized[key] = '[REDACTED]';
        continue;
      }

      // Mask email addresses
      if (lowerKey === 'email' && typeof value === 'string') {
        sanitized[key] = this.maskEmail(value);
        continue;
      }

      // Mask other PII fields
      if (piiFields.some((field) => lowerKey.includes(field.toLowerCase()))) {
        sanitized[key] = typeof value === 'string' ? '[MASKED]' : value;
        continue;
      }

      // Scrub secrets from HTML body fields — rendered templates may contain
      // temp passwords, tokens, or other credentials embedded in the markup.
      if (htmlBodyFields.includes(lowerKey) && typeof value === 'string') {
        sanitized[key] = this.scrubHtmlSecrets(value);
        continue;
      }

      // Recursively sanitize nested objects
      if (typeof value === 'object' && value !== null) {
        sanitized[key] = this.sanitizeData(value);
      } else {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Remove credentials and secrets from rendered HTML content.
   * Catches common patterns: temp passwords, reset tokens, OTP codes, etc.
   */
  private scrubHtmlSecrets(html: string): string {
    return (
      html
        // Temp passwords in <strong>...</strong> (e.g. "Your temporary password is: <strong>abc123</strong>")
        .replace(/(temporary password[^<]*<strong>)[^<]+(<\/strong>)/gi, '$1[REDACTED]$2')
        // Temp passwords as plain text after colon (e.g. "password: abc123")
        .replace(/((?:password|passcode)\s*(?:is)?\s*[:=]\s*)[^\s<]+/gi, '$1[REDACTED]')
        // OTP codes (4-8 digit sequences preceded by "code" / "otp" / "verification")
        .replace(
          /((?:code|otp|verification)\s*(?:is)?\s*[:=]?\s*(?:<[^>]*>)?)\d{4,8}/gi,
          '$1[REDACTED]',
        )
        // Reset/verify tokens in URLs (common patterns: ?token=..., /reset/..., /verify/...)
        .replace(/((?:token|reset|verify)[/=])([a-zA-Z0-9_-]{16,})/gi, '$1[REDACTED]')
    );
  }

  /**
   * Mask email addresses (show first 2 chars + domain)
   * Example: jo***@example.com
   */
  private maskEmail(email: string): string {
    if (!email || typeof email !== 'string') {
      return '[MASKED]';
    }

    const match = email.match(/^(.{2}).*(@.*)$/);
    if (match) {
      return `${match[1]}***${match[2]}`;
    }

    return '[MASKED]';
  }
}
