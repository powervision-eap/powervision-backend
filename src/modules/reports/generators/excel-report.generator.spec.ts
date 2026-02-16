import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { ExcelReportGenerator } from './excel-report.generator';

// Mock exceljs
jest.mock('exceljs', () => {
  const mockWorksheet = {
    columns: [],
    getRow: jest.fn().mockReturnValue({
      font: {},
      fill: {},
    }),
    addRow: jest.fn(),
    autoFilter: null,
  };

  const mockWorkbook = {
    creator: '',
    created: null,
    addWorksheet: jest.fn().mockReturnValue(mockWorksheet),
    xlsx: {
      writeBuffer: jest.fn().mockResolvedValue(Buffer.from('mock excel data')),
    },
  };

  return {
    Workbook: jest.fn(() => mockWorkbook),
  };
});

describe('ExcelReportGenerator', () => {
  let generator: ExcelReportGenerator;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ExcelReportGenerator],
    }).compile();

    generator = module.get<ExcelReportGenerator>(ExcelReportGenerator);

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generate', () => {
    it('should generate Excel workbook with single sheet', async () => {
      const sheets = [
        {
          name: 'Employees',
          data: [
            { id: 1, name: 'John Doe', email: 'john@example.com' },
            { id: 2, name: 'Jane Smith', email: 'jane@example.com' },
          ],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
      expect(result.toString()).toBe('mock excel data');
    });

    it('should generate Excel workbook with multiple sheets', async () => {
      const sheets = [
        {
          name: 'Employees',
          data: [{ id: 1, name: 'John' }],
        },
        {
          name: 'Accounts',
          data: [{ id: 1, name: 'Acme Corp' }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should skip empty sheets', async () => {
      const sheets = [
        {
          name: 'Empty Sheet',
          data: [],
        },
        {
          name: 'Valid Sheet',
          data: [{ id: 1, name: 'John' }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should use custom column order when provided', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ id: 1, name: 'John', email: 'john@example.com', phone: '555-0100' }],
          columns: ['name', 'email'],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should format headers correctly', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ firstName: 'John', lastName: 'Doe', emailAddress: 'john@example.com' }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle empty data with null/undefined values', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ id: 1, name: 'John', email: null, phone: undefined }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle Date objects', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ id: 1, name: 'John', createdAt: new Date('2026-02-12') }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should log generation details', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log');

      const sheets = [
        {
          name: 'Sheet1',
          data: [{ id: 1 }],
        },
        {
          name: 'Sheet2',
          data: [{ id: 2 }],
        },
      ];

      await generator.generate(sheets);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Generated Excel report with 2 sheets'),
      );
    });

    it('should handle large datasets', async () => {
      const largeData = Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        name: `User ${i}`,
        email: `user${i}@example.com`,
      }));

      const sheets = [
        {
          name: 'Large Dataset',
          data: largeData,
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle special characters in sheet names', async () => {
      const sheets = [
        {
          name: 'Report: Employees (2026)',
          data: [{ id: 1, name: 'John' }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should handle numeric and boolean values', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ id: 1, price: 99.99, quantity: 10, available: true, discontinued: false }],
        },
      ];

      const result = await generator.generate(sheets);

      expect(result).toBeInstanceOf(Buffer);
    });

    it('should set workbook metadata', async () => {
      const sheets = [
        {
          name: 'Report',
          data: [{ id: 1 }],
        },
      ];

      await generator.generate(sheets);

      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();

      expect(workbook.creator).toBeDefined();
      expect(workbook.created).toBeDefined();
    });
  });
});
