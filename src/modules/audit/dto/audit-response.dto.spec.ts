import { AuditLogResponseDto } from './audit-response.dto';
import { AuditLog } from '@/database/entities';

/**
 * Helper to build a minimal AuditLog entity for testing.
 */
function makeEntity(overrides: Partial<AuditLog> = {}): AuditLog {
  return {
    id: 'log-1',
    actorId: 'user-1',
    action: 'CREATE',
    entityType: 'user',
    entityId: 'entity-1',
    oldValue: null,
    newValue: null,
    ipAddress: '127.0.0.1',
    userAgent: 'TestAgent/1.0',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  } as AuditLog;
}

describe('AuditLogResponseDto', () => {
  describe('fromEntity', () => {
    it('should map entity fields to dto fields correctly', () => {
      const entity = makeEntity();
      const dto = AuditLogResponseDto.fromEntity(entity, 'Alice Smith');

      expect(dto.id).toBe('log-1');
      expect(dto.userId).toBe('user-1');
      expect(dto.userName).toBe('Alice Smith');
      expect(dto.action).toBe('CREATE');
      expect(dto.resourceType).toBe('user');
      expect(dto.resourceId).toBe('entity-1');
      expect(dto.details).toBeNull();
      expect(dto.ipAddress).toBe('127.0.0.1');
      expect(dto.userAgent).toBe('TestAgent/1.0');
      expect(dto.createdAt).toEqual(new Date('2026-01-01T00:00:00Z'));
    });

    it('should set details to null when both oldValue and newValue are null', () => {
      const entity = makeEntity({ oldValue: null, newValue: null });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Bob');

      expect(dto.details).toBeNull();
    });

    it('should parse valid JSON oldValue into details.oldValue', () => {
      const entity = makeEntity({ oldValue: JSON.stringify({ name: 'Old' }), newValue: null });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Bob');

      expect(dto.details).not.toBeNull();
      expect(dto.details?.oldValue).toEqual({ name: 'Old' });
      expect(dto.details?.newValue).toBeNull();
    });

    it('should parse valid JSON newValue into details.newValue', () => {
      const entity = makeEntity({ oldValue: null, newValue: JSON.stringify({ name: 'New' }) });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Bob');

      expect(dto.details).not.toBeNull();
      expect(dto.details?.oldValue).toBeNull();
      expect(dto.details?.newValue).toEqual({ name: 'New' });
    });

    it('should parse both oldValue and newValue when both are provided', () => {
      const entity = makeEntity({
        oldValue: JSON.stringify({ status: 'inactive' }),
        newValue: JSON.stringify({ status: 'active' }),
      });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Charlie');

      expect(dto.details?.oldValue).toEqual({ status: 'inactive' });
      expect(dto.details?.newValue).toEqual({ status: 'active' });
    });

    it('should return error object when oldValue contains invalid JSON — covers safeParse catch branch', () => {
      // Covers lines 31-34: catch { return { error: 'Invalid JSON', raw: ... } }
      const entity = makeEntity({ oldValue: 'not-valid-json{{{', newValue: null });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Dave');

      expect(dto.details).not.toBeNull();
      expect(dto.details?.oldValue).toEqual(
        expect.objectContaining({ error: 'Invalid JSON', raw: 'not-valid-json{{{' }),
      );
    });

    it('should return error object when newValue contains invalid JSON — covers safeParse catch branch', () => {
      // Also covers the catch branch via a different call path
      const entity = makeEntity({ oldValue: null, newValue: '{"unclosed":' });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Eve');

      expect(dto.details).not.toBeNull();
      expect(dto.details?.newValue).toEqual(expect.objectContaining({ error: 'Invalid JSON' }));
    });

    it('should truncate raw JSON to 100 chars in error object', () => {
      const longInvalidJson = 'x'.repeat(200) + '{';
      const entity = makeEntity({ oldValue: longInvalidJson, newValue: null });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Frank');

      const rawValue = (dto.details?.oldValue as { raw: string })?.raw;
      expect(rawValue).toHaveLength(100);
    });

    it('should handle null resourceId (entityId)', () => {
      const entity = makeEntity({ entityId: null as unknown as string });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Grace');

      expect(dto.resourceId).toBeNull();
    });

    it('should handle null ipAddress and userAgent', () => {
      const entity = makeEntity({ ipAddress: null, userAgent: null });
      const dto = AuditLogResponseDto.fromEntity(entity, 'Heidi');

      expect(dto.ipAddress).toBeNull();
      expect(dto.userAgent).toBeNull();
    });
  });
});
