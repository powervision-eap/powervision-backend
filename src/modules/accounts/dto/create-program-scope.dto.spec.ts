import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateProgramScopeDto } from './create-program-scope.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateProgramScopeDto {
  return plainToInstance(CreateProgramScopeDto, {
    serviceCodeId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    mode: 'face_to_face',
    sessionsIncludedEmployee: 6,
    ...overrides,
  });
}

describe('CreateProgramScopeDto', () => {
  it('should pass with all required fields', async () => {
    const dto = makeDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  describe('mode validation', () => {
    it('should accept "face_to_face"', async () => {
      const dto = makeDto({ mode: 'face_to_face' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept "virtual"', async () => {
      const dto = makeDto({ mode: 'virtual' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept "phone"', async () => {
      const dto = makeDto({ mode: 'phone' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept "chat"', async () => {
      const dto = makeDto({ mode: 'chat' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should accept "email"', async () => {
      const dto = makeDto({ mode: 'email', subModality: 'standard' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject invalid mode', async () => {
      const dto = makeDto({ mode: 'telepathy' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'mode');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });
  });

  describe('subModality validation (SubModalityMatchesModeConstraint)', () => {
    it('should pass with valid subModality for face_to_face mode', async () => {
      const dto = makeDto({ mode: 'face_to_face', subModality: 'office' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should pass with valid subModality for virtual mode', async () => {
      const dto = makeDto({ mode: 'virtual', subModality: 'zoom' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject subModality that does not match the given mode', async () => {
      // zoom is valid for virtual but not for face_to_face
      const dto = makeDto({ mode: 'face_to_face', subModality: 'zoom' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should reject subModality when mode is unknown (no valid sub-modalities)', async () => {
      // mode passes @IsIn check but we bypass it to test the constraint path
      // We use a valid mode but give an invalid subModality to trigger the false path
      const dto = makeDto({ mode: 'phone', subModality: 'invalid_sub' });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should skip subModality validation when subModality is omitted', async () => {
      const dto = makeDto({ mode: 'face_to_face' }); // no subModality
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should skip subModality validation when subModality is null', async () => {
      const dto = makeDto({ mode: 'face_to_face', subModality: null });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'subModality');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('sessionsIncludedEmployee', () => {
    it('should reject negative sessionsIncludedEmployee', async () => {
      const dto = makeDto({ sessionsIncludedEmployee: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'sessionsIncludedEmployee');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept 0 sessionsIncludedEmployee', async () => {
      const dto = makeDto({ sessionsIncludedEmployee: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'sessionsIncludedEmployee');
      expect(fieldErrors).toHaveLength(0);
    });
  });

  describe('sessionsIncludedDependent', () => {
    it('should be optional (omitted)', async () => {
      const dto = makeDto();
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'sessionsIncludedDependent');
      expect(fieldErrors).toHaveLength(0);
    });

    it('should reject negative sessionsIncludedDependent', async () => {
      const dto = makeDto({ sessionsIncludedDependent: -1 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'sessionsIncludedDependent');
      expect(fieldErrors.length).toBeGreaterThan(0);
    });

    it('should accept 0 sessionsIncludedDependent', async () => {
      const dto = makeDto({ sessionsIncludedDependent: 0 });
      const errors = await validate(dto);
      const fieldErrors = errors.filter((e) => e.property === 'sessionsIncludedDependent');
      expect(fieldErrors).toHaveLength(0);
    });
  });
});
