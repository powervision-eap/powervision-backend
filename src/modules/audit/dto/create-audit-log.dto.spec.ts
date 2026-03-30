import { validate } from 'class-validator';
import { CreateAuditLogDto } from './create-audit-log.dto';

/**
 * Helper: build a fully valid CreateAuditLogDto instance, with optional overrides.
 */
function makeDto(overrides: Partial<CreateAuditLogDto> = {}): CreateAuditLogDto {
  return Object.assign(new CreateAuditLogDto(), {
    action: 'CREATE' as const,
    entityType: 'user',
    actorId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    ...overrides,
  });
}

describe('CreateAuditLogDto', () => {
  describe('@ValidateIf on entityId', () => {
    it('skips @IsUUID when entityId is null (ValidateIf returns false)', async () => {
      const dto = makeDto({ entityId: null });
      const errors = await validate(dto);
      const entityIdErrors = errors.filter((e) => e.property === 'entityId');
      expect(entityIdErrors).toHaveLength(0);
    });

    it('skips @IsUUID when entityId is undefined (ValidateIf returns false)', async () => {
      const dto = makeDto();
      // No entityId key at all — undefined
      const errors = await validate(dto);
      const entityIdErrors = errors.filter((e) => e.property === 'entityId');
      expect(entityIdErrors).toHaveLength(0);
    });

    it('validates @IsUUID when entityId is a valid UUID (ValidateIf returns true)', async () => {
      const dto = makeDto({ entityId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' });
      const errors = await validate(dto);
      const entityIdErrors = errors.filter((e) => e.property === 'entityId');
      expect(entityIdErrors).toHaveLength(0);
    });

    it('fails @IsUUID when entityId is an invalid string (ValidateIf returns true, UUID check fails)', async () => {
      const dto = makeDto({ entityId: 'not-a-uuid' });
      const errors = await validate(dto);
      const entityIdErrors = errors.filter((e) => e.property === 'entityId');
      expect(entityIdErrors.length).toBeGreaterThan(0);
    });
  });

  describe('happy path', () => {
    it('passes with all required fields and a valid optional entityId', async () => {
      const dto = makeDto({ entityId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('passes with all required fields and no entityId', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('passes with optional fields populated', async () => {
      const dto = makeDto({
        entityId: null,
        oldValue: { status: 'inactive' },
        newValue: { status: 'active' },
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });
  });

  describe('required field validation', () => {
    it('fails when action is missing', async () => {
      const dto = makeDto({ action: undefined as unknown as 'CREATE' });
      const errors = await validate(dto);
      const actionErrors = errors.filter((e) => e.property === 'action');
      expect(actionErrors.length).toBeGreaterThan(0);
    });

    it('fails when entityType is missing', async () => {
      const dto = makeDto({ entityType: undefined as unknown as string });
      const errors = await validate(dto);
      const entityTypeErrors = errors.filter((e) => e.property === 'entityType');
      expect(entityTypeErrors.length).toBeGreaterThan(0);
    });

    it('fails when actorId is missing', async () => {
      const dto = makeDto({ actorId: undefined as unknown as string });
      const errors = await validate(dto);
      const actorIdErrors = errors.filter((e) => e.property === 'actorId');
      expect(actorIdErrors.length).toBeGreaterThan(0);
    });

    it('fails when actorId is not a valid UUID', async () => {
      const dto = makeDto({ actorId: 'not-a-uuid' });
      const errors = await validate(dto);
      const actorIdErrors = errors.filter((e) => e.property === 'actorId');
      expect(actorIdErrors.length).toBeGreaterThan(0);
    });

    it('fails when action is not a valid enum value', async () => {
      const dto = makeDto({ action: 'INVALID_ACTION' as unknown as 'CREATE' });
      const errors = await validate(dto);
      const actionErrors = errors.filter((e) => e.property === 'action');
      expect(actionErrors.length).toBeGreaterThan(0);
    });
  });
});
