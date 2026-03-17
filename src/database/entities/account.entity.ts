import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { User } from './user.entity';

export const VAT_STATUS = ['vat_registered', 'non_vat', 'vat_exempt', 'zero_rated'] as const;
export type VatStatus = (typeof VAT_STATUS)[number];

export const ACCOUNT_TYPE = ['government_agency', 'ngo', 'private_company'] as const;
export type AccountType = (typeof ACCOUNT_TYPE)[number];

export const INDUSTRY = [
  'technology',
  'healthcare',
  'finance',
  'manufacturing',
  'retail',
  'education',
  'government',
  'nonprofit',
  'other',
] as const;
export type Industry = (typeof INDUSTRY)[number];

@Index(['isActive'])
@Index(['managerId'])
@Index(['parentAccountId'])
@Entity('accounts')
export class Account extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  industry: Industry | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  state: string | null;

  @Column({ type: 'varchar', length: 100, default: 'PH' })
  country: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  website: string | null;

  @Column({ name: 'company_code', type: 'varchar', length: 20, unique: true, nullable: true })
  companyCode: string | null;

  @Column({ name: 'logo_url', type: 'varchar', length: 500, nullable: true })
  logoUrl: string | null;

  @Column({ name: 'secondary_logo_url', type: 'varchar', length: 500, nullable: true })
  secondaryLogoUrl: string | null;

  @Column({ name: 'favicon_url', type: 'varchar', length: 500, nullable: true })
  faviconUrl: string | null;

  @Column({ name: 'brand_color', type: 'varchar', length: 7, nullable: true })
  brandColor: string | null;

  @Column({ name: 'brand_name', type: 'varchar', length: 255, nullable: true })
  brandName: string | null;

  @Column({ name: 'vat_status', type: 'varchar', length: 20, nullable: true })
  vatStatus: VatStatus | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  tin: string | null;

  @Column({ name: 'bir_exemption_cert_ref', type: 'varchar', length: 100, nullable: true })
  birExemptionCertRef: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'inception_date', type: 'date', nullable: true })
  inceptionDate: Date | null;

  @Column({ name: 'termination_date', type: 'date', nullable: true })
  terminationDate: Date | null;

  @Column({ name: 'account_type', type: 'varchar', length: 50, nullable: true })
  accountType: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  alias: string | null;

  @Column({ name: 'company_aliases', type: 'text', array: true, default: [] })
  companyAliases: string[];

  @Column({ name: 'primary_office', type: 'varchar', length: 255, nullable: true })
  primaryOffice: string | null;

  @Column({ name: 'zip_code', type: 'varchar', length: 20, nullable: true })
  zipCode: string | null;

  @Column({ name: 'billing_address', type: 'varchar', length: 255, nullable: true })
  billingAddress: string | null;

  @Column({ name: 'billing_city', type: 'varchar', length: 100, nullable: true })
  billingCity: string | null;

  @Column({ name: 'billing_state', type: 'varchar', length: 50, nullable: true })
  billingState: string | null;

  @Column({ name: 'billing_zip_code', type: 'varchar', length: 20, nullable: true })
  billingZipCode: string | null;

  @Column({ name: 'billing_country', type: 'varchar', length: 100, nullable: true })
  billingCountry: string | null;

  @Column({ name: 'billing_same_as_mailing', type: 'boolean', default: false })
  billingSameAsMailing: boolean;

  @Column({ name: 'infomercials_format', type: 'varchar', length: 50, nullable: true })
  infomercialsFormat: string | null;

  @Column({ name: 'manager_id', type: 'uuid', nullable: true })
  managerId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'manager_id' })
  manager: User | null;

  @Column({ name: 'parent_account_id', type: 'uuid', nullable: true })
  parentAccountId: string | null;

  @ManyToOne(() => Account, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_account_id' })
  parentAccount: Account | null;

  @Column({ name: 'category_set_id', type: 'uuid', nullable: true })
  categorySetId: string | null;
}
