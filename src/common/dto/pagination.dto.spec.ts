import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { PaginationDto } from './pagination.dto';

describe('PaginationDto', () => {
  describe('default values', () => {
    it('should have default page = 1 and limit = 20', () => {
      const dto = new PaginationDto();

      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
    });
  });

  describe('skip getter', () => {
    it('should calculate skip correctly with default values', () => {
      const dto = new PaginationDto();

      expect(dto.skip).toBe(0); // (1-1)*20 = 0
    });

    it('should calculate skip correctly for page 2', () => {
      const dto = new PaginationDto();
      dto.page = 2;
      dto.limit = 20;

      expect(dto.skip).toBe(20); // (2-1)*20 = 20
    });

    it('should calculate skip correctly for custom limit', () => {
      const dto = new PaginationDto();
      dto.page = 3;
      dto.limit = 10;

      expect(dto.skip).toBe(20); // (3-1)*10 = 20
    });

    it('should handle undefined page by using default', () => {
      const dto = new PaginationDto();
      dto.page = undefined;
      dto.limit = 20;

      expect(dto.skip).toBe(0); // (1-1)*20 = 0
    });

    it('should handle undefined limit by using default', () => {
      const dto = new PaginationDto();
      dto.page = 2;
      dto.limit = undefined;

      expect(dto.skip).toBe(20); // (2-1)*20 = 20
    });

    it('should handle both undefined by using defaults', () => {
      const dto = new PaginationDto();
      dto.page = undefined;
      dto.limit = undefined;

      expect(dto.skip).toBe(0); // (1-1)*20 = 0
    });
  });

  describe('validation', () => {
    it('should pass validation with valid values', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '2',
        limit: '10',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.page).toBe(2);
      expect(dto.limit).toBe(10);
    });

    it('should transform string to number', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '5',
        limit: '25',
      });

      expect(typeof dto.page).toBe('number');
      expect(typeof dto.limit).toBe('number');
      expect(dto.page).toBe(5);
      expect(dto.limit).toBe(25);
    });

    it('should fail validation if page is less than 1', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '0',
        limit: '20',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('page');
    });

    it('should fail validation if page is not an integer', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '1.5',
        limit: '20',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('page');
    });

    it('should fail validation if limit is less than 1', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '1',
        limit: '0',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('limit');
    });

    it('should fail validation if limit is greater than 100', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '1',
        limit: '101',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('limit');
    });

    it('should pass validation with maximum limit of 100', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '1',
        limit: '100',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.limit).toBe(100);
    });

    it('should pass validation with minimum values', async () => {
      const dto = plainToInstance(PaginationDto, {
        page: '1',
        limit: '1',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(1);
    });

    it('should pass validation when optional fields are omitted', async () => {
      const dto = plainToInstance(PaginationDto, {});

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.page).toBe(1);
      expect(dto.limit).toBe(20);
    });
  });
});
