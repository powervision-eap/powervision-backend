import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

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

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;
}
