import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

/**
 * Predefined feature categories that email templates belong to.
 * Each category maps to a system feature area that dispatches emails.
 */
export const EMAIL_TEMPLATE_CATEGORIES = [
  'account',
  'otp',
  'password',
  'session',
  'contract',
  'license',
  'critical_case',
] as const;

export type EmailTemplateCategory = (typeof EMAIL_TEMPLATE_CATEGORIES)[number];

/** Human-readable labels for each category (used in Swagger docs / frontend). */
export const EMAIL_TEMPLATE_CATEGORY_LABELS: Record<EmailTemplateCategory, string> = {
  account: 'Account',
  otp: 'OTP',
  password: 'Password',
  session: 'Session',
  contract: 'Contract',
  license: 'License',
  critical_case: 'Critical Case',
};

/**
 * Email template entity - Branded email templates with handlebars variables
 */
@Entity('email_templates')
export class EmailTemplate extends BaseEntity {
  @Column({ name: 'account_id', type: 'uuid', nullable: true })
  accountId: string | null; // null = global template

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account | null;

  @Index('IDX_email_templates_category')
  @Column({ type: 'varchar', length: 30, default: 'account' })
  category: EmailTemplateCategory;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  @Column({ name: 'body_html', type: 'text' })
  bodyHtml: string;

  @Column({ name: 'body_text', type: 'text', nullable: true })
  bodyText: string | null;

  @Column({ type: 'jsonb', nullable: true })
  variables: string[] | null; // e.g. ['firstName', 'companyName', 'resetLink']

  @Column({ name: 'header_html', type: 'text', nullable: true })
  headerHtml: string | null; // optional custom header override

  @Column({ name: 'footer_html', type: 'text', nullable: true })
  footerHtml: string | null; // optional custom footer override (disclaimer, unsubscribe text)

  /**
   * TipTap/Maily editor JSON (canonical design source when present).
   * NULL for legacy templates created via the raw HTML editor.
   * When non-null, @maily-to/render is used; bodyHtml is a safety fallback.
   */
  @Column({ name: 'design_json', type: 'jsonb', nullable: true })
  designJson: Record<string, unknown> | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
