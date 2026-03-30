import { Injectable, NotFoundException, ConflictException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as Handlebars from 'handlebars';
import { EmailTemplate, Account } from '@/database/entities';
import type { EmailTemplateCategory } from '@/database/entities/email-template.entity';
import { AuditService } from '../audit/audit.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';

@Injectable()
export class EmailTemplatesService {
  private readonly logger = new Logger(EmailTemplatesService.name);

  constructor(
    @InjectRepository(EmailTemplate)
    private readonly templateRepository: Repository<EmailTemplate>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(category?: EmailTemplateCategory): Promise<EmailTemplate[]> {
    return this.templateRepository.find({
      where: { deletedAt: IsNull(), ...(category ? { category } : {}) },
      order: { category: 'ASC', code: 'ASC' },
    });
  }

  async findById(id: string): Promise<EmailTemplate> {
    const template = await this.templateRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!template) {
      throw new NotFoundException(`Email template ${id} not found`);
    }
    return template;
  }

  async findByCode(code: string): Promise<EmailTemplate> {
    const template = await this.templateRepository.findOne({
      where: { code, isActive: true, deletedAt: IsNull() },
    });
    if (!template) {
      throw new NotFoundException(`Email template "${code}" not found`);
    }
    return template;
  }

  private sanitizeHtml(html: string): string {
    return html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/(?<=[\s<])on\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '')
      .replace(/\{\{\{(.+?)\}\}\}/g, '{{$1}}');
  }

  async create(dto: CreateEmailTemplateDto, actorId: string): Promise<EmailTemplate> {
    const existing = await this.templateRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Template code "${dto.code}" already exists`);
    }

    const sanitizedDto = {
      ...dto,
      ...(dto.bodyHtml && { bodyHtml: this.sanitizeHtml(dto.bodyHtml) }),
      ...(dto.headerHtml && { headerHtml: this.sanitizeHtml(dto.headerHtml) }),
      ...(dto.footerHtml && { footerHtml: this.sanitizeHtml(dto.footerHtml) }),
    };
    const template = this.templateRepository.create({ ...sanitizedDto, createdBy: actorId });
    const saved = await this.templateRepository.save(template);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'email_template',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(id: string, dto: UpdateEmailTemplateDto, actorId: string): Promise<EmailTemplate> {
    const template = await this.findById(id);
    const sanitizedDto = {
      ...dto,
      ...(dto.bodyHtml && { bodyHtml: this.sanitizeHtml(dto.bodyHtml) }),
      ...(dto.headerHtml && { headerHtml: this.sanitizeHtml(dto.headerHtml) }),
      ...(dto.footerHtml && { footerHtml: this.sanitizeHtml(dto.footerHtml) }),
    };
    Object.assign(template, sanitizedDto, { updatedBy: actorId });
    const updated = await this.templateRepository.save(template);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'email_template',
      entityId: id,
      actorId,
      newValue: updated,
    });

    return updated;
  }

  async remove(id: string, actorId: string): Promise<void> {
    const template = await this.findById(id);
    await this.templateRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'email_template',
      entityId: id,
      actorId,
      oldValue: template,
    });
  }

  renderTemplate(bodyHtml: string, variables: Record<string, string>): string {
    // Use shared sanitizeHtml() — strips <script> tags, on* event handlers,
    // and {{{triple-stash}}} raw blocks that bypass Handlebars escaping.
    const sanitized = this.sanitizeHtml(bodyHtml);

    // { noEscape: false } → HTML-escaping ON (this is the Handlebars default).
    // All {{var}} output is escaped; safe against XSS in rendered emails.
    const compiled = Handlebars.compile(sanitized, { noEscape: false });
    return compiled(variables);
  }

  /**
   * Renders a TipTap/Maily JSON document to HTML with variable substitution.
   *
   * Uses `@maily-to/render` (server-side React Email renderer). Dynamic import
   * defers loading React/render until first use, reducing cold-start cost.
   *
   * @param designJson - TipTap JSONContent from the Maily editor
   * @param variables  - Key-value map of template variables to substitute
   */
  private async renderMailyDesignJson(
    designJson: Record<string, unknown>,
    variables: Record<string, string>,
  ): Promise<string> {
    const { Maily } = await import('@maily-to/render');
    // REASON: @maily-to/render's Maily constructor expects JSONContent from @tiptap/core,
    // which is structurally identical to Record<string, unknown> but not assignable without cast.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const maily = new Maily(designJson as any);
    maily.setVariableValues(variables);
    const html = await maily.render();

    // Handlebars post-pass: catches {{variable}} patterns typed as plain text
    // in the Maily editor instead of inserted via the variable picker node.
    // renderTemplate HTML-escapes values and strips scripts (defense in depth).
    if (html.includes('{{')) {
      return this.renderTemplate(html, variables);
    }
    return html;
  }

  /**
   * Renders a full template with optional header/footer overrides and
   * auto-injects account branding (companyLogo) when the template has an accountId.
   *
   * Rendering path:
   *  - If `template.designJson` is set → Maily renderer (@maily-to/render), canonical.
   *  - Otherwise → Handlebars on combined bodyHtml (legacy path).
   *  - If Maily render throws → falls back to Handlebars with a warning log.
   */
  async renderFullTemplate(
    template: EmailTemplate,
    variables: Record<string, string>,
  ): Promise<string> {
    // Auto-inject companyLogo from account branding
    const enrichedVars = { ...variables };
    if (template.accountId && !enrichedVars['companyLogo']) {
      const account = await this.accountRepository.findOne({
        where: { id: template.accountId },
        select: ['id', 'logoUrl'],
      });
      if (account?.logoUrl) {
        enrichedVars['companyLogo'] = account.logoUrl;
      }
    }

    // Maily path: designJson is canonical when present
    if (template.designJson) {
      try {
        return await this.renderMailyDesignJson(template.designJson, enrichedVars);
      } catch (renderError: unknown) {
        const message = renderError instanceof Error ? renderError.message : String(renderError);
        this.logger.warn(
          `Maily render failed for template ${template.id}, falling back to Handlebars: ${message}`,
        );
        // Fall through to Handlebars fallback below
      }
    }

    // Legacy Handlebars path: build combined HTML from header + body + footer
    let combinedHtml = template.bodyHtml;
    if (template.headerHtml) {
      combinedHtml = `${template.headerHtml}\n${combinedHtml}`;
    }
    if (template.footerHtml) {
      combinedHtml = `${combinedHtml}\n${template.footerHtml}`;
    }

    return this.renderTemplate(combinedHtml, enrichedVars);
  }
}
