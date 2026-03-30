import {
  Controller,
  Get,
  Post,
  Param,
  Req,
  BadRequestException,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { FastifyRequest } from 'fastify';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { ImportService } from './import.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { Account } from '@/database/entities';

type FastifyRequestWithMultipart = FastifyRequest & {
  file?: () => Promise<{
    filename: string;
    mimetype: string;
    fields: Record<string, { value: string }>;
    toBuffer: () => Promise<Buffer>;
  }>;
};

@ApiTags('Import')
@Controller('import')
@ApiBearerAuth()
export class ImportController {
  constructor(
    private readonly importService: ImportService,
    private readonly blobService: AzureBlobService,
    @InjectRepository(Account)
    private readonly accountRepo: Repository<Account>,
  ) {}

  @Post('employees')
  @RequirePermission('employee_bulk_upload', 'create')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload CSV and start employee bulk import' })
  async createImport(@Req() req: FastifyRequestWithMultipart, @CurrentUser('sub') actorId: string) {
    const file = await req.file?.();
    if (!file) throw new BadRequestException('No file uploaded');

    const accountId = file.fields?.['accountId']?.value?.trim();
    if (!accountId) throw new BadRequestException('accountId is required');

    // Validate account exists and fetch companyCode
    const account = await this.accountRepo.findOne({ where: { id: accountId } });
    if (!account) throw new BadRequestException(`Account ${accountId} not found`);

    const buffer = await file.toBuffer();
    if (buffer.length === 0) throw new BadRequestException('Uploaded file is empty');

    // Quick row count from CSV content (header excluded)
    const content = buffer.toString('utf-8');
    const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const totalRows = Math.max(lines.length - 1, 0); // exclude header

    if (totalRows === 0) {
      throw new BadRequestException('CSV file contains no data rows');
    }

    // Upload file to Azure Blob (or local filesystem in dev)
    const blobName = `imports/${accountId}/${Date.now()}-${file.filename}`;
    const fileUrl = await this.blobService.uploadFile(blobName, buffer, 'imports', 'text/csv');

    // Create import job with blob URL and account's company code
    return this.importService.createJob(
      accountId,
      'employees',
      file.filename,
      fileUrl,
      totalRows,
      actorId,
      account.companyCode,
    );
  }

  @Get('jobs')
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'List import jobs' })
  getJobs() {
    return this.importService.findAll();
  }

  @Get('jobs/:id')
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Get import job status' })
  getJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.importService.findById(id);
  }
}
