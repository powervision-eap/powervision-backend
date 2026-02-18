import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class PdfReportGenerator {
  private readonly logger = new Logger(PdfReportGenerator.name);

  /**
   * Generate PDF report using pdfkit.
   * Creates a formatted table-based report with header and branding.
   */
  async generate(
    title: string,
    data: Record<string, unknown>[],
    columns?: string[],
  ): Promise<Buffer> {
    // Dynamic import to avoid issues when pdfkit isn't installed
    const PDFDocument = (await import('pdfkit')).default;

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => {
        const result = Buffer.concat(chunks);
        this.logger.log(`Generated PDF report: ${title} (${result.length} bytes)`);
        resolve(result);
      });
      doc.on('error', reject);

      // Header
      doc.fontSize(18).font('Helvetica-Bold').text('PowerVision', { align: 'center' });
      doc.fontSize(14).font('Helvetica').text(title, { align: 'center' });
      doc
        .fontSize(10)
        .fillColor('#666666')
        .text(`Generated: ${new Date().toLocaleString()}`, { align: 'center' });
      doc.moveDown(2);

      if (data.length === 0) {
        doc
          .fontSize(12)
          .fillColor('#000000')
          .text('No data available for this report.', { align: 'center' });
        doc.end();
        return;
      }

      const headers = columns || Object.keys(data[0]);
      const colWidth = (doc.page.width - 100) / Math.min(headers.length, 6);

      // Table header
      doc.fontSize(9).font('Helvetica-Bold').fillColor('#000000');
      let xPos = 50;
      for (const header of headers.slice(0, 6)) {
        doc.text(this.formatHeader(header), xPos, doc.y, {
          width: colWidth,
          continued: false,
        });
        xPos += colWidth;
      }

      doc.moveDown(0.5);
      doc
        .strokeColor('#CCCCCC')
        .lineWidth(1)
        .moveTo(50, doc.y)
        .lineTo(doc.page.width - 50, doc.y)
        .stroke();
      doc.moveDown(0.3);

      // Table rows
      doc.fontSize(8).font('Helvetica').fillColor('#333333');
      for (const row of data) {
        if (doc.y > doc.page.height - 80) {
          doc.addPage();
        }

        xPos = 50;
        const yPos = doc.y;
        for (const header of headers.slice(0, 6)) {
          const value: unknown = row[header];
          const text =
            value instanceof Date
              ? value.toLocaleDateString()
              : String((value as string | number | boolean) ?? '');
          doc.text(text.substring(0, 30), xPos, yPos, {
            width: colWidth,
            continued: false,
          });
          xPos += colWidth;
        }
        doc.moveDown(0.3);
      }

      // Footer
      doc.moveDown(2);
      doc.fontSize(8).fillColor('#999999').text(`Total records: ${data.length}`, 50, doc.y);
      doc.text('Confidential — PowerVision EAP', { align: 'center' });

      doc.end();
    });
  }

  private formatHeader(key: string): string {
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (s) => s.toUpperCase())
      .trim();
  }
}
