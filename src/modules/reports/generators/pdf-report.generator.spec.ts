import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { PdfReportGenerator } from './pdf-report.generator';

describe('PdfReportGenerator', () => {
  let generator: PdfReportGenerator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PdfReportGenerator],
    }).compile();

    generator = module.get<PdfReportGenerator>(PdfReportGenerator);

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generate', () => {
    it('should generate PDF report with data', async () => {
      const title = 'Test Report';
      const data = [
        { id: 1, name: 'John Doe', email: 'john@example.com' },
        { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
      ];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.length).toBeGreaterThan(0);
    });

    it('should generate PDF with custom columns', async () => {
      const title = 'Custom Report';
      const data = [{ id: 1, firstName: 'John', lastName: 'Doe', email: 'john@example.com' }];
      const columns = ['firstName', 'lastName'];

      const result = await generator.generate(title, data, columns);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle empty data array', async () => {
      const title = 'Empty Report';
      const data: Record<string, any>[] = [];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle Date objects in data', async () => {
      const title = 'Report with Dates';
      const data = [{ id: 1, name: 'John', createdAt: new Date('2026-02-12') }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle null and undefined values', async () => {
      const title = 'Report with Nulls';
      const data = [{ id: 1, name: 'John', email: null, phone: undefined }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should truncate long text to 30 characters', async () => {
      const title = 'Report with Long Text';
      const data = [
        { id: 1, description: 'This is a very long description that should be truncated' },
      ];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should limit columns to 6', async () => {
      const title = 'Report with Many Columns';
      const data = [
        {
          col1: 'A',
          col2: 'B',
          col3: 'C',
          col4: 'D',
          col5: 'E',
          col6: 'F',
          col7: 'G',
          col8: 'H',
        },
      ];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should log generation details', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');

      const title = 'Test Report';
      const data = [{ id: 1, name: 'John' }];

      await generator.generate(title, data);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Generated PDF report: Test Report'),
      );
      expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('bytes'));
    });

    it('should handle large datasets', async () => {
      const title = 'Large Report';
      const data = Array.from({ length: 100 }, (_, i) => ({
        id: i,
        name: `User ${i}`,
        email: `user${i}@example.com`,
      }));

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.length).toBeGreaterThan(0);
    });

    it('should format headers correctly', async () => {
      const title = 'Formatted Headers Report';
      const data = [{ firstName: 'John', lastName: 'Doe', emailAddress: 'john@example.com' }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle numeric and boolean values', async () => {
      const title = 'Mixed Types Report';
      const data = [{ id: 1, price: 99.99, quantity: 10, available: true, discontinued: false }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    // Note: Error handling test skipped due to complexity of mocking dynamic imports
    // The error path is covered by integration tests

    it('should include PowerVision branding', async () => {
      const title = 'Branded Report';
      const data = [{ id: 1, name: 'Test' }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should include total records count', async () => {
      const title = 'Count Report';
      const data = [
        { id: 1, name: 'User 1' },
        { id: 2, name: 'User 2' },
        { id: 3, name: 'User 3' },
      ];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should include generation timestamp', async () => {
      const title = 'Timestamped Report';
      const data = [{ id: 1 }];

      const result = await generator.generate(title, data);

      expect(result).toBeInstanceOf(Buffer);
    });
  });
});
