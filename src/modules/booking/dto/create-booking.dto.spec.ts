import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import {
  CreateBookingDto,
  RescheduleBookingDto,
  CancelBookingDto,
  RecordConsentDto,
} from './create-booking.dto';

// ─── CreateBookingDto ────────────────────────────────────────────────────────

function makeCreateBooking(overrides: Record<string, unknown> = {}): CreateBookingDto {
  return plainToInstance(CreateBookingDto, {
    caseId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    providerId: 'b2c3d4e5-f6a7-8901-bcde-f12345678901',
    scheduledAt: '2026-03-15T10:00:00.000Z',
    ...overrides,
  });
}

describe('CreateBookingDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeCreateBooking());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(makeCreateBooking({ sessionType: 'individual' }));
    expect(errors).toHaveLength(0);
  });

  describe('caseId', () => {
    it('should fail when caseId is missing', async () => {
      const errors = await validate(makeCreateBooking({ caseId: undefined }));
      expect(errors.filter((e) => e.property === 'caseId').length).toBeGreaterThan(0);
    });

    it('should fail when caseId is not a valid UUID', async () => {
      const errors = await validate(makeCreateBooking({ caseId: 'not-a-uuid' }));
      expect(errors.filter((e) => e.property === 'caseId').length).toBeGreaterThan(0);
    });
  });

  describe('providerId', () => {
    it('should fail when providerId is missing', async () => {
      const errors = await validate(makeCreateBooking({ providerId: undefined }));
      expect(errors.filter((e) => e.property === 'providerId').length).toBeGreaterThan(0);
    });

    it('should fail when providerId is not a valid UUID', async () => {
      const errors = await validate(makeCreateBooking({ providerId: 'invalid' }));
      expect(errors.filter((e) => e.property === 'providerId').length).toBeGreaterThan(0);
    });
  });

  describe('scheduledAt', () => {
    it('should fail when scheduledAt is missing', async () => {
      const errors = await validate(makeCreateBooking({ scheduledAt: undefined }));
      expect(errors.filter((e) => e.property === 'scheduledAt').length).toBeGreaterThan(0);
    });

    it('should fail when scheduledAt is not a valid date string', async () => {
      const errors = await validate(makeCreateBooking({ scheduledAt: 'not-a-date' }));
      expect(errors.filter((e) => e.property === 'scheduledAt').length).toBeGreaterThan(0);
    });
  });

  describe('sessionType', () => {
    it('should be optional', async () => {
      const errors = await validate(makeCreateBooking());
      expect(errors.filter((e) => e.property === 'sessionType')).toHaveLength(0);
    });
  });
});

// ─── RescheduleBookingDto ────────────────────────────────────────────────────

function makeReschedule(overrides: Record<string, unknown> = {}): RescheduleBookingDto {
  return plainToInstance(RescheduleBookingDto, {
    newScheduledAt: '2026-04-01T09:00:00.000Z',
    ...overrides,
  });
}

describe('RescheduleBookingDto', () => {
  it('should pass with required field', async () => {
    const errors = await validate(makeReschedule());
    expect(errors).toHaveLength(0);
  });

  it('should fail when newScheduledAt is missing', async () => {
    const errors = await validate(makeReschedule({ newScheduledAt: undefined }));
    expect(errors.filter((e) => e.property === 'newScheduledAt').length).toBeGreaterThan(0);
  });

  it('should fail when newScheduledAt is not a valid date string', async () => {
    const errors = await validate(makeReschedule({ newScheduledAt: 'bad-date' }));
    expect(errors.filter((e) => e.property === 'newScheduledAt').length).toBeGreaterThan(0);
  });

  it('reason should be optional', async () => {
    const errors = await validate(makeReschedule());
    expect(errors.filter((e) => e.property === 'reason')).toHaveLength(0);
  });
});

// ─── CancelBookingDto ────────────────────────────────────────────────────────

function makeCancel(overrides: Record<string, unknown> = {}): CancelBookingDto {
  return plainToInstance(CancelBookingDto, {
    reason: 'Schedule conflict',
    ...overrides,
  });
}

describe('CancelBookingDto', () => {
  it('should pass with a valid reason', async () => {
    const errors = await validate(makeCancel());
    expect(errors).toHaveLength(0);
  });

  it('should fail when reason is missing', async () => {
    const errors = await validate(makeCancel({ reason: undefined }));
    expect(errors.filter((e) => e.property === 'reason').length).toBeGreaterThan(0);
  });

  it('should fail when reason is an empty string', async () => {
    const errors = await validate(makeCancel({ reason: '' }));
    expect(errors.filter((e) => e.property === 'reason').length).toBeGreaterThan(0);
  });
});

// ─── RecordConsentDto ────────────────────────────────────────────────────────

function makeConsent(overrides: Record<string, unknown> = {}): RecordConsentDto {
  return plainToInstance(RecordConsentDto, {
    version: '1.0',
    consentText: 'I agree to the terms of the EAP service.',
    isAccepted: true,
    ...overrides,
  });
}

describe('RecordConsentDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeConsent());
    expect(errors).toHaveLength(0);
  });

  it('should fail when version is missing', async () => {
    const errors = await validate(makeConsent({ version: undefined }));
    expect(errors.filter((e) => e.property === 'version').length).toBeGreaterThan(0);
  });

  it('should fail when version is an empty string', async () => {
    const errors = await validate(makeConsent({ version: '' }));
    expect(errors.filter((e) => e.property === 'version').length).toBeGreaterThan(0);
  });

  it('should fail when consentText is missing', async () => {
    const errors = await validate(makeConsent({ consentText: undefined }));
    expect(errors.filter((e) => e.property === 'consentText').length).toBeGreaterThan(0);
  });

  it('should fail when consentText is an empty string', async () => {
    const errors = await validate(makeConsent({ consentText: '' }));
    expect(errors.filter((e) => e.property === 'consentText').length).toBeGreaterThan(0);
  });

  it('should fail when isAccepted is missing', async () => {
    const errors = await validate(makeConsent({ isAccepted: undefined }));
    expect(errors.filter((e) => e.property === 'isAccepted').length).toBeGreaterThan(0);
  });
});
