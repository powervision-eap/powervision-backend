import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateSessionDto } from './create-session.dto';
import { SESSION_STATUS } from '@/database/entities/session.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateSessionDto {
  return plainToInstance(CreateSessionDto, {
    caseId: 'case-001',
    providerId: 'prov-001',
    sessionNumber: 1,
    scheduledAt: '2026-04-01T10:00:00.000Z',
    ...overrides,
  });
}

describe('CreateSessionDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        sessionType: 'individual',
        status: 'scheduled',
        notes: 'First session after intake.',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('caseId', () => {
    it('should fail when caseId is missing', async () => {
      const errors = await validate(makeDto({ caseId: undefined }));
      expect(errors.filter((e) => e.property === 'caseId').length).toBeGreaterThan(0);
    });
  });

  describe('providerId', () => {
    it('should fail when providerId is missing', async () => {
      const errors = await validate(makeDto({ providerId: undefined }));
      expect(errors.filter((e) => e.property === 'providerId').length).toBeGreaterThan(0);
    });
  });

  describe('sessionNumber', () => {
    it('should fail when sessionNumber is missing', async () => {
      const errors = await validate(makeDto({ sessionNumber: undefined }));
      expect(errors.filter((e) => e.property === 'sessionNumber').length).toBeGreaterThan(0);
    });

    it('should accept 1 (minimum boundary)', async () => {
      const errors = await validate(makeDto({ sessionNumber: 1 }));
      expect(errors.filter((e) => e.property === 'sessionNumber')).toHaveLength(0);
    });

    it('should reject 0 (below minimum)', async () => {
      const errors = await validate(makeDto({ sessionNumber: 0 }));
      expect(errors.filter((e) => e.property === 'sessionNumber').length).toBeGreaterThan(0);
    });

    it('should reject -1', async () => {
      const errors = await validate(makeDto({ sessionNumber: -1 }));
      expect(errors.filter((e) => e.property === 'sessionNumber').length).toBeGreaterThan(0);
    });

    it('should reject non-integer values', async () => {
      const errors = await validate(makeDto({ sessionNumber: 1.5 }));
      expect(errors.filter((e) => e.property === 'sessionNumber').length).toBeGreaterThan(0);
    });
  });

  describe('scheduledAt', () => {
    it('should fail when scheduledAt is missing', async () => {
      const errors = await validate(makeDto({ scheduledAt: undefined }));
      expect(errors.filter((e) => e.property === 'scheduledAt').length).toBeGreaterThan(0);
    });

    it('should reject an invalid date string', async () => {
      const errors = await validate(makeDto({ scheduledAt: 'not-a-date' }));
      expect(errors.filter((e) => e.property === 'scheduledAt').length).toBeGreaterThan(0);
    });
  });

  describe('status', () => {
    it('should accept all valid SESSION_STATUS values', async () => {
      for (const status of SESSION_STATUS) {
        const errors = await validate(makeDto({ status }));
        expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
      }
    });

    it('should reject invalid status values', async () => {
      const errors = await validate(makeDto({ status: 'pending' }));
      expect(errors.filter((e) => e.property === 'status').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'status')).toHaveLength(0);
    });
  });

  describe('optional fields', () => {
    it('sessionType should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'sessionType')).toHaveLength(0);
    });

    it('notes should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'notes')).toHaveLength(0);
    });
  });
});
