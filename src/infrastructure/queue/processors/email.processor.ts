import { Processor, WorkerHost, OnWorkerEvent, InjectQueue } from '@nestjs/bullmq';
import { Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { DeadLetterService } from '../dead-letter.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { EmailTemplatesService } from '@/modules/email-templates/email-templates.service';

export interface EmailJobData {
  to: string;
  subject: string;
  htmlContent: string;
  textContent?: string;
  templateCode?: string;
  templateVariables?: Record<string, string>;
}

interface ResolvedEmailContent {
  htmlContent: string;
  subject: string;
  plainText?: string;
}

/**
 * Email processor - Sends emails via Azure Communication Services
 * Concurrency: 5 per pod
 * lockDuration: 120s — Azure email API can take 3-10s per send, template
 *   resolution adds DB queries, and Docker-local Redis can lose locks on
 *   brief connection hiccups between process() and moveToFinished().
 * stalledInterval: 120s — matches lockDuration to prevent premature stall
 *   detection from stealing the lock while a job is still completing.
 * maxStalledCount: 2 — tolerate one stalled check before marking as failed
 *   (default 1 is too aggressive for Docker-local Redis).
 *
 * When `templateCode` is provided the processor resolves and renders the
 * named template before dispatch; `htmlContent` / `subject` are fallbacks
 * used when the template is not found (e.g. seed not yet run).
 */
@Processor('email', {
  concurrency: 5,
  lockDuration: 120_000,
  stalledInterval: 120_000,
  maxStalledCount: 2,
})
export class EmailProcessor extends WorkerHost implements OnModuleInit {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(
    private readonly deadLetterService: DeadLetterService,
    private readonly azureEmailService: AzureEmailService,
    private readonly emailTemplatesService: EmailTemplatesService,
    @InjectQueue('email') private readonly emailQueue: Queue,
  ) {
    super();
  }

  /**
   * On startup, purge zombie stalled jobs that are stuck in an infinite retry loop.
   * BullMQ's stall-check can re-queue jobs even after maxStalledCount is exceeded
   * when the worker restarts, because the stall counter resets. This catches jobs
   * whose attemptsMade vastly exceeds their configured attempts limit.
   */
  async onModuleInit(): Promise<void> {
    try {
      // Jobs stuck in "waiting" or "delayed" with excessive attempts are zombies.
      // Also clean any lingering failed jobs that should have been removed.
      const stalled = await this.emailQueue.getJobs(['waiting', 'delayed'], 0, 50);
      let cleaned = 0;
      for (const job of stalled) {
        const maxAttempts = job.opts.attempts ?? 5;
        if (job.attemptsMade > maxAttempts * 2) {
          this.logger.warn(
            `Removing zombie email job ${job.id} (${job.attemptsMade} attempts, max ${maxAttempts})`,
          );
          await job.remove();
          cleaned++;
        }
      }
      if (cleaned > 0) {
        this.logger.log(`Cleaned ${cleaned} zombie email job(s) on startup`);
      }
    } catch (error) {
      // Non-fatal — don't block startup
      this.logger.warn(`Failed to clean zombie jobs: ${(error as Error).message}`);
    }
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    // Validate required fields — subject/htmlContent serve as template fallbacks,
    // so they are always required even when templateCode is supplied.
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

    const { htmlContent, subject, plainText } = await this.resolveEmailContent(job);

    await this.azureEmailService.sendEmail({
      to: job.data.to,
      subject,
      body: htmlContent,
      isHtml: true,
      ...(plainText && { plainText }),
    });

    this.logger.log(`Email job ${job.id} completed`);
  }

  /**
   * Resolve the final HTML and subject for an email job.
   * If `templateCode` is set, fetches and renders the named template.
   * Falls back to `htmlContent` / `subject` when the template is missing
   * (e.g. db:seed not yet run or template soft-deleted).
   */
  private async resolveEmailContent(job: Job<EmailJobData>): Promise<ResolvedEmailContent> {
    if (!job.data.templateCode) {
      return { htmlContent: job.data.htmlContent, subject: job.data.subject };
    }

    try {
      const template = await this.emailTemplatesService.findByCode(job.data.templateCode);
      const rendered = await this.emailTemplatesService.renderFullTemplate(
        template,
        job.data.templateVariables ?? {},
      );
      // Render subject through Handlebars too — allows {{variables}} in template subjects
      // (e.g. "Contract Expiry — {{contractNumber}}")
      const vars = job.data.templateVariables ?? {};
      const renderedSubject = template.subject.includes('{{')
        ? this.emailTemplatesService.renderTemplate(template.subject, vars)
        : template.subject;
      // Include plain text alternative when the template provides bodyText — improves
      // deliverability and spam score (multipart/alternative is best practice for HTML emails).
      const plainText = template.bodyText
        ? this.emailTemplatesService.renderTemplate(template.bodyText, vars)
        : undefined;
      return { htmlContent: rendered, subject: renderedSubject, plainText };
    } catch (error) {
      if (error instanceof NotFoundException) {
        this.logger.warn(
          `Template "${job.data.templateCode}" not found — falling back to htmlContent`,
        );
        return { htmlContent: job.data.htmlContent, subject: job.data.subject };
      }
      throw error;
    }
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

  /**
   * Catch worker-level errors (e.g. "Missing lock for job" after the email was
   * already sent). These are non-fatal — the email is delivered, only the
   * BullMQ bookkeeping (moveToFinished) failed. Logging at warn level keeps
   * the console clean while preserving observability.
   */
  @OnWorkerEvent('error')
  onError(error: Error) {
    if (error.message?.includes('Missing lock')) {
      this.logger.warn(`BullMQ lock lost (non-fatal — email was already sent): ${error.message}`);
      return;
    }
    this.logger.error(`Email worker error: ${error.message}`, error.stack);
  }
}
