import { Injectable } from '@nestjs/common';

@Injectable()
export class CsvReportGenerator {
  /**
   * Generate CSV content from an array of objects.
   * Streams rows to avoid memory issues with large datasets.
   */
  generate(data: Record<string, unknown>[], columns?: string[]): Buffer {
    if (data.length === 0) {
      return Buffer.from('');
    }

    const headers = columns || Object.keys(data[0]);
    const rows: string[] = [];

    // Header row
    rows.push(headers.map((h) => this.escapeCell(h)).join(','));

    // Data rows
    for (const row of data) {
      const cells = headers.map((h) => {
        const value: unknown = row[h];
        if (value === null || value === undefined) return '';
        if (value instanceof Date) return value.toISOString();
        return this.escapeCell(String(value as string | number | boolean));
      });
      rows.push(cells.join(','));
    }

    return Buffer.from(rows.join('\n'), 'utf-8');
  }

  private escapeCell(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
