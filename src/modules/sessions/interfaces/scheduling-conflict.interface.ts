import { Session } from '@/database/entities';

export interface ConflictResult {
  hasConflict: boolean;
  conflicts: Session[];
  /** ISO strings for suggested alternative slots */
  suggestedSlots: string[];
}

export interface ResolutionResult {
  /** Whether the new session can be scheduled as-is */
  canSchedule: boolean;
  /** Sessions that would be displaced to accommodate the new session */
  displaced: Session[];
}
