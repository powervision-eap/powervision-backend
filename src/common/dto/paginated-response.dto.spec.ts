import { PaginatedResponseDto } from './paginated-response.dto';

describe('PaginatedResponseDto', () => {
  describe('constructor', () => {
    it('should create a paginated response with default page and limit', () => {
      const data = [{ id: 1 }, { id: 2 }];
      const total = 50;

      const result = new PaginatedResponseDto(data, total);

      expect(result.data).toEqual(data);
      expect(result.meta.page).toBe(1);
      expect(result.meta.limit).toBe(20);
      expect(result.meta.total).toBe(50);
      expect(result.meta.totalPages).toBe(3); // Math.ceil(50/20) = 3
      expect(result.meta.hasNext).toBe(true); // 1*20 < 50
      expect(result.meta.hasPrev).toBe(false); // page > 1
    });

    it('should create a paginated response with custom page and limit', () => {
      const data = [{ id: 1 }, { id: 2 }, { id: 3 }];
      const total = 100;
      const page = 2;
      const limit = 10;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.data).toEqual(data);
      expect(result.meta.page).toBe(2);
      expect(result.meta.limit).toBe(10);
      expect(result.meta.total).toBe(100);
      expect(result.meta.totalPages).toBe(10); // Math.ceil(100/10) = 10
      expect(result.meta.hasNext).toBe(true); // 2*10 < 100
      expect(result.meta.hasPrev).toBe(true); // 2 > 1
    });

    it('should calculate hasNext correctly when on last page', () => {
      const data = [{ id: 1 }];
      const total = 21;
      const page = 2;
      const limit = 20;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.meta.hasNext).toBe(false); // 2*20 >= 21
      expect(result.meta.hasPrev).toBe(true); // 2 > 1
    });

    it('should calculate hasPrev correctly on first page', () => {
      const data = [{ id: 1 }];
      const total = 5;
      const page = 1;
      const limit = 20;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.meta.hasNext).toBe(false); // 1*20 >= 5
      expect(result.meta.hasPrev).toBe(false); // 1 <= 1
    });

    it('should handle empty data array', () => {
      const data: any[] = [];
      const total = 0;

      const result = new PaginatedResponseDto(data, total);

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
      expect(result.meta.totalPages).toBe(0); // Math.ceil(0/20) = 0
      expect(result.meta.hasNext).toBe(false);
      expect(result.meta.hasPrev).toBe(false);
    });

    it('should calculate totalPages correctly with exact division', () => {
      const data: any[] = [];
      const total = 40;
      const page = 1;
      const limit = 20;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.meta.totalPages).toBe(2); // Math.ceil(40/20) = 2
    });

    it('should calculate totalPages correctly with remainder', () => {
      const data: any[] = [];
      const total = 45;
      const page = 1;
      const limit = 20;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.meta.totalPages).toBe(3); // Math.ceil(45/20) = 3
    });

    it('should handle page beyond total pages', () => {
      const data: any[] = [];
      const total = 10;
      const page = 5;
      const limit = 20;

      const result = new PaginatedResponseDto(data, total, page, limit);

      expect(result.meta.page).toBe(5);
      expect(result.meta.hasNext).toBe(false); // 5*20 >= 10
      expect(result.meta.hasPrev).toBe(true); // 5 > 1
    });

    it('should handle various data types in the array', () => {
      const data = [
        { id: 'uuid-1', name: 'Test 1' },
        { id: 'uuid-2', name: 'Test 2' },
      ];
      const total = 2;

      const result = new PaginatedResponseDto(data, total);

      expect(result.data).toEqual(data);
      expect(result.data[0].id).toBe('uuid-1');
      expect(result.data[1].name).toBe('Test 2');
    });
  });

  describe('PaginationMeta', () => {
    it('should have correct property types', () => {
      const data = [{ id: 1 }];
      const result = new PaginatedResponseDto(data, 50, 2, 10);

      expect(typeof result.meta.page).toBe('number');
      expect(typeof result.meta.limit).toBe('number');
      expect(typeof result.meta.total).toBe('number');
      expect(typeof result.meta.totalPages).toBe('number');
      expect(typeof result.meta.hasNext).toBe('boolean');
      expect(typeof result.meta.hasPrev).toBe('boolean');
    });
  });
});
