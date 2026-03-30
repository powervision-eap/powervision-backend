import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateSelfDto } from './update-self.dto';

describe('UpdateSelfDto', () => {
  describe('transformation', () => {
    it('should trim whitespace from firstName', () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: '  Alice  ' });
      expect(dto.firstName).toBe('Alice');
    });

    it('should trim whitespace from lastName', () => {
      const dto = plainToInstance(UpdateSelfDto, { lastName: '  Smith  ' });
      expect(dto.lastName).toBe('Smith');
    });

    it('should leave non-string firstName values unchanged before validation', () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: 123 });
      // Transform guard: non-string values pass through as-is (class-validator will then reject)
      expect(dto.firstName).toBe(123 as unknown as string);
    });

    it('should leave non-string lastName values unchanged before validation', () => {
      const dto = plainToInstance(UpdateSelfDto, { lastName: 456 });
      // Transform guard: non-string values pass through as-is (class-validator will then reject)
      expect(dto.lastName).toBe(456 as unknown as string);
    });
  });

  describe('validation', () => {
    it('should pass when both fields are valid strings', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: 'Alice', lastName: 'Smith' });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should pass when both fields are omitted (@IsOptional)', async () => {
      const dto = plainToInstance(UpdateSelfDto, {});
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should pass with only firstName provided', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: 'Alice' });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should pass with only lastName provided', async () => {
      const dto = plainToInstance(UpdateSelfDto, { lastName: 'Smith' });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should reject whitespace-only firstName after @Transform trim → @MinLength(1)', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: '   ' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const err = errors.find((e) => e.property === 'firstName');
      expect(err).toBeDefined();
      expect(err!.constraints).toHaveProperty('minLength');
    });

    it('should reject whitespace-only lastName after @Transform trim → @MinLength(1)', async () => {
      const dto = plainToInstance(UpdateSelfDto, { lastName: '   ' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const err = errors.find((e) => e.property === 'lastName');
      expect(err).toBeDefined();
      expect(err!.constraints).toHaveProperty('minLength');
    });

    it('should reject firstName exceeding 100 characters', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: 'A'.repeat(101) });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const err = errors.find((e) => e.property === 'firstName');
      expect(err).toBeDefined();
      expect(err!.constraints).toHaveProperty('maxLength');
    });

    it('should reject lastName exceeding 100 characters', async () => {
      const dto = plainToInstance(UpdateSelfDto, { lastName: 'B'.repeat(101) });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const err = errors.find((e) => e.property === 'lastName');
      expect(err).toBeDefined();
      expect(err!.constraints).toHaveProperty('maxLength');
    });

    it('should accept firstName at exactly 100 characters', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: 'A'.repeat(100) });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should accept firstName at exactly 1 character after trim', async () => {
      const dto = plainToInstance(UpdateSelfDto, { firstName: ' A ' });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(dto.firstName).toBe('A');
    });
  });
});
