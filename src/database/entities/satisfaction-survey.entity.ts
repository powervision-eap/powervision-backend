import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';
import { Session } from './session.entity';
import { Employee } from './employee.entity';

/**
 * Satisfaction survey entity - Post-session feedback from employees
 */
@Entity('satisfaction_surveys')
export class SatisfactionSurvey extends BaseEntity {
  @Column({ name: 'session_id', type: 'uuid' })
  sessionId: string;

  @ManyToOne(() => Session, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'session_id' })
  session: Session;

  @Column({ name: 'employee_id', type: 'uuid' })
  employeeId: string;

  @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee: Employee;

  @Column({ name: 'overall_rating', type: 'int' })
  overallRating: number; // 1-5

  @Column({ name: 'counselor_rating', type: 'int', nullable: true })
  counselorRating: number | null; // 1-5

  @Column({ type: 'text', nullable: true })
  comments: string | null;

  @Column({ name: 'is_anonymous', type: 'boolean', default: false })
  isAnonymous: boolean;
}
