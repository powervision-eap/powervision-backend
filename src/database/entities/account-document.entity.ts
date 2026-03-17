import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Account } from './account.entity';

/**
 * Account Document — files attached to an account (MOAs, NDAs, contracts, etc.)
 *
 * Files are stored in Azure Blob Storage under the `documents` container,
 * with path: {accountId}/{uuid}.{ext}
 *
 * `label` is the user-supplied display name (e.g. "MOA 2025", "NDA – Tela").
 * `originalFilename` preserves the name of the uploaded file.
 */
@Index(['accountId'])
@Entity('account_documents')
export class AccountDocument extends BaseEntity {
  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  /** User-supplied display label (customisable after upload) */
  @Column({ type: 'varchar', length: 255 })
  label: string;

  /** Original filename from the upload (for Content-Disposition) */
  @Column({ name: 'original_filename', type: 'varchar', length: 500 })
  originalFilename: string;

  /** Blob storage path — used to generate SAS URLs / local downloads */
  @Column({ name: 'storage_path', type: 'varchar', length: 1000 })
  storagePath: string;

  @Column({ name: 'mime_type', type: 'varchar', length: 100, nullable: true })
  mimeType: string | null;

  /** File size in bytes */
  @Column({ name: 'file_size', type: 'bigint', nullable: true })
  fileSize: number | null;
}
