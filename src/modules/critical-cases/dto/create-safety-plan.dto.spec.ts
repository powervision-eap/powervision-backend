import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateSafetyPlanDto } from './create-safety-plan.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateSafetyPlanDto {
  return plainToInstance(CreateSafetyPlanDto, { ...overrides });
}

describe('CreateSafetyPlanDto', () => {
  it('should pass with an empty object (all fields optional)', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all fields populated', async () => {
    const errors = await validate(
      makeDto({
        warningSignals: ['feeling hopeless', 'isolation'],
        copingStrategies: ['breathing exercises', 'journaling'],
        supportContacts: [{ name: 'Jane Doe', phone: '09171234567' }],
        emergencyContacts: [{ name: 'Crisis Hotline', phone: '1553' }],
        environmentSafetySteps: 'Remove medications from easy reach.',
        agreedByEmployee: true,
        reviewDate: '2026-04-01',
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('warningSignals', () => {
    it('should accept a valid array', async () => {
      const errors = await validate(makeDto({ warningSignals: ['hopelessness'] }));
      expect(errors.filter((e) => e.property === 'warningSignals')).toHaveLength(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'warningSignals')).toHaveLength(0);
    });

    it('should reject a non-array value', async () => {
      const errors = await validate(makeDto({ warningSignals: 'hopelessness' }));
      expect(errors.filter((e) => e.property === 'warningSignals').length).toBeGreaterThan(0);
    });
  });

  describe('copingStrategies', () => {
    it('should accept a valid array', async () => {
      const errors = await validate(makeDto({ copingStrategies: ['breathing'] }));
      expect(errors.filter((e) => e.property === 'copingStrategies')).toHaveLength(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'copingStrategies')).toHaveLength(0);
    });

    it('should reject a non-array value', async () => {
      const errors = await validate(makeDto({ copingStrategies: 'breathing' }));
      expect(errors.filter((e) => e.property === 'copingStrategies').length).toBeGreaterThan(0);
    });
  });

  describe('supportContacts', () => {
    it('should accept a valid array', async () => {
      const errors = await validate(
        makeDto({ supportContacts: [{ name: 'Jane Doe', phone: '09171234567' }] }),
      );
      expect(errors.filter((e) => e.property === 'supportContacts')).toHaveLength(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'supportContacts')).toHaveLength(0);
    });

    it('should reject a non-array value', async () => {
      const errors = await validate(makeDto({ supportContacts: 'Jane Doe' }));
      expect(errors.filter((e) => e.property === 'supportContacts').length).toBeGreaterThan(0);
    });
  });

  describe('emergencyContacts', () => {
    it('should accept a valid array', async () => {
      const errors = await validate(
        makeDto({ emergencyContacts: [{ name: 'Crisis Hotline', phone: '1553' }] }),
      );
      expect(errors.filter((e) => e.property === 'emergencyContacts')).toHaveLength(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'emergencyContacts')).toHaveLength(0);
    });

    it('should reject a non-array value', async () => {
      const errors = await validate(makeDto({ emergencyContacts: 'Crisis Hotline' }));
      expect(errors.filter((e) => e.property === 'emergencyContacts').length).toBeGreaterThan(0);
    });
  });

  describe('reviewDate', () => {
    it('should accept a valid ISO date string', async () => {
      const errors = await validate(makeDto({ reviewDate: '2026-06-01' }));
      expect(errors.filter((e) => e.property === 'reviewDate')).toHaveLength(0);
    });

    it('should reject an invalid date string', async () => {
      const errors = await validate(makeDto({ reviewDate: 'not-a-date' }));
      expect(errors.filter((e) => e.property === 'reviewDate').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'reviewDate')).toHaveLength(0);
    });
  });

  describe('agreedByEmployee', () => {
    it('should reject a non-boolean value', async () => {
      const errors = await validate(makeDto({ agreedByEmployee: 'yes' }));
      expect(errors.filter((e) => e.property === 'agreedByEmployee').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'agreedByEmployee')).toHaveLength(0);
    });
  });
});
