import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from './base.entity';

@Index(['isActive'])
@Entity('accounts')
export class Account extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  industry: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  state: string | null;

  @Column({ type: 'varchar', length: 100, default: 'USA' })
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

  @Column({ name: 'vat_status', type: 'varchar', length: 20, nullable: true })
  vatStatus: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  tin: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  headcount: number;
}
