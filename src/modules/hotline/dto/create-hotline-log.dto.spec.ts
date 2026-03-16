import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateHotlineLogDto } from './create-hotline-log.dto';
import { CALL_TYPE } from '@/database/entities/hotline-log.entity';

function makeDto(overrides: Record<string, unknown> = {}): CreateHotlineLogDto {
  return plainToInstance(CreateHotlineLogDto, {
    accountId: 'acc-001',
    callerName: 'Juan dela Cruz',
    callType: 'information',
    summary: 'Caller asked about EAP services available.',
    receivedBy: 'user-001',
    ...overrides,
  });
}

describe('CreateHotlineLogDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        callerId: 'emp-001',
        callerPhone: '+63912345678',
        caseId: 'case-001',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('accountId', () => {
    it('should fail when accountId is missing', async () => {
      const errors = await validate(makeDto({ accountId: undefined }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });
  });

  describe('callerName', () => {
    it('should fail when callerName is missing', async () => {
      const errors = await validate(makeDto({ callerName: undefined }));
      expect(errors.filter((e) => e.property === 'callerName').length).toBeGreaterThan(0);
    });
  });

  describe('callType', () => {
    it('should accept all valid CALL_TYPE values', async () => {
      for (const callType of CALL_TYPE) {
        const errors = await validate(makeDto({ callType }));
        expect(errors.filter((e) => e.property === 'callType')).toHaveLength(0);
      }
    });

    it('should reject invalid callType values', async () => {
      const errors = await validate(makeDto({ callType: 'inquiry' }));
      expect(errors.filter((e) => e.property === 'callType').length).toBeGreaterThan(0);
    });

    it('should fail when callType is missing', async () => {
      const errors = await validate(makeDto({ callType: undefined }));
      expect(errors.filter((e) => e.property === 'callType').length).toBeGreaterThan(0);
    });
  });

  describe('summary', () => {
    it('should fail when summary is missing', async () => {
      const errors = await validate(makeDto({ summary: undefined }));
      expect(errors.filter((e) => e.property === 'summary').length).toBeGreaterThan(0);
    });
  });

  describe('receivedBy', () => {
    it('should fail when receivedBy is missing', async () => {
      const errors = await validate(makeDto({ receivedBy: undefined }));
      expect(errors.filter((e) => e.property === 'receivedBy').length).toBeGreaterThan(0);
    });
  });

  describe('optional fields', () => {
    it('callerId should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'callerId')).toHaveLength(0);
    });

    it('callerPhone should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'callerPhone')).toHaveLength(0);
    });

    it('caseId should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'caseId')).toHaveLength(0);
    });
  });
});
