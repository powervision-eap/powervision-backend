import { AuditLog } from '@/database/entities';

/**
 * Audit Log Response DTO
 *
 * Maps backend entity fields to frontend-expected field names
 * and includes user information via join
 */
export class AuditLogResponseDto {
  id: string;
  userId: string; // Mapped from actorId
  userName: string; // Joined from users table
  action: string;
  resourceType: string; // Mapped from entityType
  resourceId: string | null; // Mapped from entityId (nullable for auth events)
  details: {
    // Combined from oldValue/newValue
    oldValue: unknown;
    newValue: unknown;
  } | null;
  ipAddress: string | null;
  userAgent: string | null;
  /** Stored as a Date object on the entity; serialized as an ISO-8601 string over the wire. */
  createdAt: Date;

  /**
   * Safely parse JSON with error handling
   * @param json JSON string to parse
   * @returns Parsed object or error information
   */
  private static safeParse(json: string): unknown {
    try {
      return JSON.parse(json);
    } catch {
      return { error: 'Invalid JSON', raw: json.substring(0, 100) };
    }
  }

  /**
   * Map entity to response DTO
   * @param entity AuditLog entity
   * @param userName User's full name (from join)
   */
  static fromEntity(entity: AuditLog, userName: string): AuditLogResponseDto {
    const dto = new AuditLogResponseDto();
    dto.id = entity.id;
    dto.userId = entity.actorId;
    dto.userName = userName;
    dto.action = entity.action;
    dto.resourceType = entity.entityType;
    dto.resourceId = entity.entityId;

    // Combine oldValue and newValue into details object with safe parsing
    dto.details =
      entity.oldValue || entity.newValue
        ? {
            oldValue: entity.oldValue ? this.safeParse(entity.oldValue) : null,
            newValue: entity.newValue ? this.safeParse(entity.newValue) : null,
          }
        : null;

    dto.ipAddress = entity.ipAddress;
    dto.userAgent = entity.userAgent;
    dto.createdAt = entity.createdAt;

    return dto;
  }
}
