import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AdminPaginationDto } from './admin-pagination.dto';

describe('AdminPaginationDto', () => {
  describe('default values', () => {
    it('should have default page = 1 and limit = 20', () => {
      const dto = new AdminPaginationDto();
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
    });
  });

  describe('skip getter', () => {
    it('should calculate skip correctly with defaults', () => {
      const dto = new AdminPaginationDto();
      expect(dto.skip).toBe(0);
    });

    it('should calculate skip for page 2', () => {
      const dto = new AdminPaginationDto();
      dto.page = 2;
      dto.limit = 20;
      expect(dto.skip).toBe(20);
    });
  });

  describe('validation', () => {
    it('should pass with limit = 500 (admin max)', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '1', limit: '500' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
      expect(dto.limit).toBe(500);
    });

    it('should pass with limit = 100', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '1', limit: '100' });
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
    });

    it('should fail if limit exceeds 500', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '1', limit: '501' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('limit');
    });

    it('should fail if limit is less than 1', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '1', limit: '0' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('limit');
    });

    it('should fail if page is less than 1', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '0', limit: '20' });
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('page');
    });

    it('should pass when fields are omitted (all optional)', async () => {
      const dto = plainToInstance(AdminPaginationDto, {});
      const errors = await validate(dto);
      expect(errors).toHaveLength(0);
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
    });

    it('should transform strings to numbers', async () => {
      const dto = plainToInstance(AdminPaginationDto, { page: '3', limit: '250' });
      expect(typeof dto.page).toBe('number');
      expect(typeof dto.limit).toBe('number');
      expect(dto.page).toBe(3);
      expect(dto.limit).toBe(250);
    });
  });
});
