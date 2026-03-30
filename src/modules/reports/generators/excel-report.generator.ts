import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class ExcelReportGenerator {
  private readonly logger = new Logger(ExcelReportGenerator.name);

  /**
   * Generate XLSX content using exceljs.
   * Supports multiple sheets for complex reports.
   */
  async generate(
    sheets: { name: string; data: Record<string, unknown>[]; columns?: string[] }[],
  ): Promise<Buffer> {
    // Dynamic import to avoid issues when exceljs isn't installed
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'PowerVision';
    workbook.created = new Date();

    for (const sheet of sheets) {
      if (sheet.data.length === 0) continue;

      const worksheet = workbook.addWorksheet(sheet.name);
      const headers = sheet.columns || Object.keys(sheet.data[0]);

      // Style header row
      worksheet.columns = headers.map((h) => ({
        header: this.formatHeader(h),
        key: h,
        width: Math.max(h.length + 5, 15),
      }));

      const headerRow = worksheet.getRow(1);
      headerRow.font = { bold: true };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' },
      };

      // Add data rows
      for (const row of sheet.data) {
        const values: Record<string, unknown> = {};
        for (const h of headers) {
          values[h] = row[h] ?? '';
        }
        worksheet.addRow(values);
      }

      // Auto-filter
      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: headers.length },
      };
    }

    const buffer = await workbook.xlsx.writeBuffer();
    this.logger.log(`Generated Excel report with ${sheets.length} sheets`);
    return Buffer.from(buffer);
  }

  private formatHeader(key: string): string {
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (s) => s.toUpperCase())
      .trim();
  }
}
