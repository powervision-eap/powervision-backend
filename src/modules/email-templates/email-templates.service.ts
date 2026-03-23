import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as Handlebars from 'handlebars';
import { EmailTemplate, Account } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';

@Injectable()
export class EmailTemplatesService {
  constructor(
    @InjectRepository(EmailTemplate)
    private readonly templateRepository: Repository<EmailTemplate>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(): Promise<EmailTemplate[]> {
    return this.templateRepository.find({
      where: { deletedAt: IsNull() },
      order: { code: 'ASC' },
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
   * Renders a full template with optional header/footer overrides and
   * auto-injects account branding (companyLogo) when the template has an accountId.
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

    // Build the combined HTML: optional headerHtml + bodyHtml + optional footerHtml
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
