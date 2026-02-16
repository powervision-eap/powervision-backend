import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { DeadLetterService } from '../dead-letter.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';

export interface EmailJobData {
  to: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
  templateCode?: string;
  templateVariables?: Record<string, string>;
}

/**
 * Email processor - Sends emails via Azure Communication Services
 * Concurrency: 5 per pod
 */
@Processor('email', { concurrency: 5 })
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(
    private readonly deadLetterService: DeadLetterService,
    private readonly azureEmailService: AzureEmailService,
  ) {
    super();
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    // Validate required fields
    if (!job.data.to || !job.data.subject) {
      this.logger.error(
        `Email job ${job.id} missing required fields: to=${job.data.to}, subject=${job.data.subject}`,
      );
      throw new Error('Missing required fields: to or subject');
    }

    // Safe PII masking with null guard
    /* istanbul ignore next - defensive check, job.data.to is guaranteed by validation above */
    const maskedEmail = job.data.to ? job.data.to.replace(/(.{2}).*(@.*)/, '$1***$2') : '[MISSING]';
    this.logger.log(`Processing email job ${job.id} to ${maskedEmail}`);

    await this.azureEmailService.sendEmail({
      to: job.data.to,
      subject: job.data.subject,
      body: job.data.htmlContent,
      isHtml: true,
    });

    this.logger.log(`Email job ${job.id} completed`);
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<EmailJobData>, error: Error) {
    this.logger.error(
      `Email job ${job.id} failed (attempt ${job.attemptsMade}/${job.opts.attempts}): ${error.message}`,
    );

    // Send to dead-letter queue after all retries exhausted
    if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
      await this.deadLetterService.sendToDeadLetter('email', job.id ?? '', job.data, error.message);
    }
  }
}
