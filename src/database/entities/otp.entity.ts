import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { User } from './user.entity';

/**
 * OTP entity - One-time passwords for MFA and password reset
 * Single Responsibility: Manages OTP codes and their lifecycle
 */
@Index(['userId', 'type', 'isUsed'])
@Index(['expiresAt'])
@Entity('otps')
export class Otp {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Exclude()
  @Column({ type: 'varchar', length: 10 })
  code: string;

  @Column({ type: 'varchar', length: 30 })
  type: string; // login_mfa | password_reset

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Exclude()
  @Column({ type: 'int', default: 0 })
  attempts: number; // Max 3

  @Column({ name: 'is_used', type: 'boolean', default: false })
  isUsed: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export const OTP_TYPE = ['login_mfa', 'password_reset'] as const;
export type OtpType = (typeof OTP_TYPE)[number];
