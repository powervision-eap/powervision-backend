import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Case } from './case.entity';

/**
 * Chat message entity - In-app messaging between employee and provider
 * Backed by Azure SignalR for real-time delivery
 */
@Index(['caseId'])
@Index(['senderId'])
@Entity('chat_messages')
export class ChatMessage extends BaseEntity {
  @Column({ name: 'case_id', type: 'uuid' })
  caseId: string;

  @ManyToOne(() => Case, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'case_id' })
  case: Case;

  @Column({ name: 'sender_id', type: 'uuid' })
  senderId: string;

  @Column({ name: 'sender_type', type: 'varchar', length: 20 })
  senderType: string; // employee | provider

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'content_type', type: 'varchar', length: 20, default: 'text' })
  contentType: string; // text | image | file

  @Column({ name: 'file_url', type: 'varchar', length: 500, nullable: true })
  fileUrl: string | null;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt: Date | null;
}

export const SENDER_TYPE = ['employee', 'provider'] as const;
export type SenderType = (typeof SENDER_TYPE)[number];

export const CONTENT_TYPE = ['text', 'image', 'file'] as const;
export type ContentType = (typeof CONTENT_TYPE)[number];
