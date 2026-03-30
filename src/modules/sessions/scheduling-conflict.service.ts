import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Between } from 'typeorm';
import { Session } from '@/database/entities';
import { ConflictResult, ResolutionResult } from './interfaces/scheduling-conflict.interface';

/**
 * S3 scaffold — Conflict resolution for session scheduling.
 *
 * Priority rules (per workshop requirements):
 *   1. Client sessions block provider availability
 *   2. First-confirmed session takes precedence
 *   3. Critical cases (priority='urgent'/'high') override non-critical
 *
 * TODO: S3 — Implement full conflict detection and resolution logic.
 */
@Injectable()
export class SchedulingConflictService {
  private readonly logger = new Logger(SchedulingConflictService.name);

  constructor(
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
  ) {}

  /**
   * Detect overlapping sessions for a provider in the given time window.
   * @param providerId UUID of the provider
   * @param scheduledAt Start of the proposed session
   * @param durationMinutes Duration of the proposed session in minutes
   */
  async detectConflicts(
    providerId: string,
    scheduledAt: Date,
    durationMinutes: number,
  ): Promise<ConflictResult> {
    // TODO: S3 — Query overlapping sessions. Current stub always returns no conflict.
    // Implementation: find sessions where provider matches and time windows overlap.
    const windowEnd = new Date(scheduledAt.getTime() + durationMinutes * 60 * 1000);

    this.logger.debug(
      `[ConflictCheck] provider=${providerId} window=${scheduledAt.toISOString()}–${windowEnd.toISOString()}`,
    );

    // Stub: find sessions in the same window (no overlap logic yet)
    const candidates = await this.sessionRepository.find({
      where: {
        providerId,
        deletedAt: IsNull(),
        scheduledAt: Between(scheduledAt, windowEnd),
      },
    });

    // TODO: S3 — Implement proper overlap detection (consider session duration).
    // For now return hasConflict=false to avoid breaking existing flow.
    return {
      hasConflict: false,
      conflicts: candidates,
      suggestedSlots: [],
    };
  }

  /**
   * Apply priority rules to determine if the new session can displace existing ones.
   * @param conflicts Overlapping sessions detected by detectConflicts
   * @param newSession The proposed new session metadata
   */
  resolveByPriority(
    conflicts: Session[],
    newSession: { caseId: string; priority: string },
  ): ResolutionResult {
    // TODO: S3 — Implement priority comparison:
    //   - urgent/high priority case can displace low/normal
    //   - first-confirmed always wins at same priority level
    this.logger.debug(
      `[ConflictResolve] newSession.priority=${newSession.priority} conflictCount=${conflicts.length}`,
    );

    return { canSchedule: true, displaced: [] };
  }
}
