import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Employee } from './employee.entity';
import { Provider } from './provider.entity';
import { Account } from './account.entity';
import { ProblemCategory } from './problem-category.entity';

@Index(['employeeId'])
@Index(['providerId'])
@Index(['accountId'])
@Index(['status'])
@Entity('cases')
export class Case extends BaseEntity {
  @Column({ name: 'case_number', type: 'varchar', length: 50, unique: true })
  caseNumber: string;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee: Employee;

  @Column({ name: 'provider_id', type: 'uuid', nullable: true })
  providerId: string | null;

  @ManyToOne(() => Provider, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'provider_id' })
  provider: Provider | null;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'account_id' })
  account: Account;

  @Column({ name: 'problem_category_id', type: 'uuid', nullable: true })
  problemCategoryId: string | null;

  @ManyToOne(() => ProblemCategory, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'problem_category_id' })
  problemCategory: ProblemCategory | null;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: string;

  @Column({ type: 'varchar', length: 20, default: 'normal' })
  priority: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;
}

export const CASE_STATUS = ['open', 'in_progress', 'closed', 'cancelled'] as const;
export type CaseStatus = (typeof CASE_STATUS)[number];

export const CASE_PRIORITY = ['low', 'normal', 'high', 'urgent'] as const;
export type CasePriority = (typeof CASE_PRIORITY)[number];
