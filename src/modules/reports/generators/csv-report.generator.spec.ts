import { Test, TestingModule } from '@nestjs/testing';
import { CsvReportGenerator } from './csv-report.generator';

describe('CsvReportGenerator', () => {
  let generator: CsvReportGenerator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CsvReportGenerator],
    }).compile();

    generator = module.get<CsvReportGenerator>(CsvReportGenerator);
  });

  describe('generate', () => {
    it('should generate CSV from array of objects', () => {
      const data = [
        { id: 1, name: 'John Doe', email: 'john@example.com' },
        { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
      ];

      const result = generator.generate(data);

      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');

      expect(lines[0]).toBe('id,name,email');
      expect(lines[1]).toBe('1,John Doe,john@example.com');
      expect(lines[2]).toBe('2,Jane Smith,jane@example.com');
    });

    it('should handle empty data array', () => {
      const data: Record<string, any>[] = [];

      const result = generator.generate(data);

      expect(result.toString('utf-8')).toBe('');
    });

    it('should escape cells containing commas', () => {
      const data = [{ name: 'Doe, John', position: 'Developer' }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain('"Doe, John"');
    });

    it('should escape cells containing double quotes', () => {
      const data = [{ name: 'John "Johnny" Doe', position: 'Developer' }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain('"John ""Johnny"" Doe"');
    });

    it('should escape cells containing newlines', () => {
      const data = [{ name: 'John Doe', notes: 'Line 1\nLine 2' }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain('"Line 1\nLine 2"');
    });

    it('should handle null and undefined values', () => {
      const data = [{ id: 1, name: 'John', email: null, phone: undefined }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');

      expect(lines[0]).toBe('id,name,email,phone');
      expect(lines[1]).toBe('1,John,,');
    });

    it('should convert Date objects to ISO strings', () => {
      const date = new Date('2026-02-12T10:00:00Z');
      const data = [{ id: 1, createdAt: date }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain(date.toISOString());
    });

    it('should use custom column order when provided', () => {
      const data = [{ id: 1, name: 'John', email: 'john@example.com', phone: '555-0100' }];

      const result = generator.generate(data, ['name', 'email']);
      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');

      expect(lines[0]).toBe('name,email');
      expect(lines[1]).toBe('John,john@example.com');
      expect(csvContent).not.toContain('phone');
    });

    it('should handle objects with different keys', () => {
      const data = [
        { id: 1, name: 'John' },
        { id: 2, email: 'jane@example.com' },
      ];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');

      expect(lines[0]).toBe('id,name');
      expect(lines[1]).toBe('1,John');
      expect(lines[2]).toBe('2,');
    });

    it('should handle special characters correctly', () => {
      const data = [{ name: "O'Brien", company: 'Smith & Co.', position: 'Manager/Director' }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain("O'Brien");
      expect(csvContent).toContain('Smith & Co.');
      expect(csvContent).toContain('Manager/Director');
    });

    it('should handle large datasets', () => {
      const data = Array.from({ length: 10000 }, (_, i) => ({
        id: i,
        name: `User ${i}`,
        email: `user${i}@example.com`,
      }));

      const result = generator.generate(data);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.length).toBeGreaterThan(0);

      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');
      expect(lines).toHaveLength(10001); // header + 10000 data rows
    });

    it('should handle numeric values correctly', () => {
      const data = [{ id: 1, price: 99.99, quantity: 10, available: true }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');
      const lines = csvContent.split('\n');

      expect(lines[1]).toBe('1,99.99,10,true');
    });

    it('should handle complex nested objects by converting to strings', () => {
      const data = [{ id: 1, metadata: { key: 'value' } }];

      const result = generator.generate(data);
      const csvContent = result.toString('utf-8');

      expect(csvContent).toContain('[object Object]');
    });
  });
});
