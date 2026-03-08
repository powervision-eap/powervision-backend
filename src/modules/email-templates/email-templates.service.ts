import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as Handlebars from 'handlebars';
import { EmailTemplate } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';

@Injectable()
export class EmailTemplatesService {
  constructor(
    @InjectRepository(EmailTemplate)
    private readonly templateRepository: Repository<EmailTemplate>,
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
      .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '')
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

    // Compile with default Handlebars escaping (noEscape: false enables HTML escaping)
    // All template variables are automatically HTML-escaped to prevent XSS
    const compiled = Handlebars.compile(sanitized, { noEscape: false });
    return compiled(variables);
  }
}
