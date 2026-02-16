import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { AssessmentTemplate } from './assessment-template.entity';
import { Case } from './case.entity';
import { Employee } from './employee.entity';

export type AssessmentStatus = 'draft' | 'completed';

@Entity('assessment_responses')
export class AssessmentResponse extends BaseEntity {
  @Column({ name: 'template_id', type: 'uuid' })
  templateId: string;

  @ManyToOne(() => AssessmentTemplate, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'template_id' })
  template: AssessmentTemplate;

  @Column({ name: 'case_id', type: 'uuid', nullable: true })
  caseId: string | null;

  @ManyToOne(() => Case, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'case_id' })
  case: Case | null;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee: Employee;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: AssessmentStatus;

  @Column({ type: 'jsonb', default: [] })
  answers: { questionId: number; value: number }[];

  @Column({ name: 'total_score', type: 'int', nullable: true })
  totalScore: number | null;

  @Column({ name: 'risk_level', type: 'varchar', length: 20, nullable: true })
  riskLevel: string | null;

  @Column({ name: 'result_label', type: 'varchar', length: 100, nullable: true })
  resultLabel: string | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}
