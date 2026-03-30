import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository, In, IsNull } from 'typeorm';
import { Job } from 'bullmq';
import { DeadLetterService } from '../dead-letter.service';
import { AzureBlobService } from '@/integrations/azure-blob/azure-blob.service';
import { ImportJob, Employee, Role, ImportJobError } from '@/database/entities';
import { isSubaddressAllowed } from '@/common/validators';
import { AuditService } from '@/modules/audit/audit.service';
import { UsersService } from '@/modules/users/users.service';
import { SYSTEM_ACTOR_ID, EMPLOYEE_ROLE_NAME } from '@/common/constants/system.constants';

export interface ImportJobData {
  importJobId: string;
  accountId: string;
  fileUrl: string;
  type: 'employees' | 'dependents';
  companyCode?: string | null;
}

interface ParsedRow {
  /** Optional — auto-generated at insert time when absent. Required only for upsert matching. */
  employeeNumber?: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  department?: string;
  position?: string;
  hireDate?: string;
  officeLocation?: string;
  division?: string;
  businessUnit?: string;
  entity?: string;
  status?: string;
  separationDate?: string;
  terminatedDate?: string;
}

/**
 * Import processor - Bulk CSV/XLSX employee imports
 * Concurrency: 1 per pod (heavy operation)
 *
 * Flow:
 * 1. Download file from Azure Blob
 * 2. Parse CSV rows
 * 3. Validate each row
 * 4. Insert employees in batches
 * 5. Update import job status
 *
 * lockDuration: 10 minutes (600000ms) - prevents job from being stalled during long CSV imports
 */
@Processor('import', { concurrency: 1, lockDuration: 600000 })
export class ImportProcessor extends WorkerHost {
  private readonly logger = new Logger(ImportProcessor.name);

  constructor(
    private readonly deadLetterService: DeadLetterService,
    private readonly blobService: AzureBlobService,
    @InjectRepository(ImportJob)
    private readonly importJobRepo: Repository<ImportJob>,
    @InjectRepository(Employee)
    private readonly employeeRepo: Repository<Employee>,
    @InjectRepository(Role)
    private readonly roleRepo: Repository<Role>,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
  ) {
    super();
  }

  async process(job: Job<ImportJobData>): Promise<void> {
    const { importJobId, accountId, fileUrl, type, companyCode } = job.data;
    this.logger.log(`Processing import job ${importJobId} for account ${accountId} (${type})`);

    // Mark as processing
    await this.importJobRepo.update(importJobId, {
      status: 'processing',
      startedAt: new Date(),
    });

    try {
      // 1. Download file from blob storage
      const fileContent = await this.downloadFile(fileUrl);

      if (!fileContent) {
        const errorMsg = `Failed to download file from blob storage: ${fileUrl}`;
        this.logger.error(errorMsg);
        await this.importJobRepo.update(importJobId, {
          status: 'failed',
          errors: [{ error: errorMsg }],
          completedAt: new Date(),
        });
        throw new Error(errorMsg);
      }

      // 2. Parse CSV
      const rows = this.parseCsv(fileContent.toString('utf-8'));
      this.logger.log(`Parsed ${rows.length} rows from CSV`);

      // 3. Validate and insert in batches
      let processedRows = 0;
      let successCount = 0;
      let errorCount = 0;
      const errors: ImportJobError[] = [];
      const batchSize = 50;

      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);

        // Validate all rows in batch first
        const validatedBatch: Array<{ row: ParsedRow; rowNumber: number }> = [];
        for (const row of batch) {
          processedRows++;
          const validation = this.validateRow(row, processedRows);

          if (validation.error) {
            errorCount++;
            errors.push({ row: processedRows, error: validation.error });
            continue;
          }

          validatedBatch.push({ row, rowNumber: processedRows });
        }

        if (validatedBatch.length === 0) {
          // All rows in this batch failed validation, skip to next batch
          /* istanbul ignore next - keep last 100 errors, or null if none */
          await this.importJobRepo.update(importJobId, {
            processedRows,
            successCount,
            errorCount,
            errors: errors.length > 0 ? errors.slice(-100) : null,
          });
          await job.updateProgress(Math.round((processedRows / rows.length) * 100));
          continue;
        }

        // OPTIMIZATION: Batch lookup only rows that carry an explicit employee number
        const rowsWithNumber = validatedBatch.filter((v) => Boolean(v.row.employeeNumber));
        const explicitNumbers = rowsWithNumber.map((v) => v.row.employeeNumber as string);
        const existingEmployees =
          explicitNumbers.length > 0
            ? await this.employeeRepo.find({
                where: { accountId, employeeNumber: In(explicitNumbers) },
              })
            : [];

        // Create a map for quick lookup
        const existingMap = new Map<string, Employee>();
        existingEmployees.forEach((emp) => {
          existingMap.set(emp.employeeNumber, emp);
        });

        // Separate into inserts and updates.
        // Rows without an employee number always go to the insert path with an auto-generated ID.
        const toInsert: Array<{ employee: Employee; rowNumber: number }> = [];
        const toUpdate: Array<{ existing: Employee; row: ParsedRow; rowNumber: number }> = [];

        for (const { row, rowNumber } of validatedBatch) {
          const existing = row.employeeNumber ? existingMap.get(row.employeeNumber) : undefined;
          const resolvedNumber =
            row.employeeNumber || `EMP-${randomUUID().slice(0, 8).toUpperCase()}`;

          if (existing) {
            toUpdate.push({ existing, row, rowNumber });
          } else {
            toInsert.push({
              employee: this.employeeRepo.create({
                accountId,
                employeeNumber: resolvedNumber,
                firstName: row.firstName,
                lastName: row.lastName,
                email: row.email ? row.email.toLowerCase().trim() : null,
                phone: row.phone || null,
                department: row.department || null,
                position: row.position || null,
                companyCode: companyCode ?? null,
                hireDate: row.hireDate ? new Date(row.hireDate) : null,
                officeLocation: row.officeLocation || null,
                division: row.division || null,
                businessUnit: row.businessUnit || null,
                entity: row.entity || null,
                status:
                  row.status && ['active', 'pending', 'inactive', 'separated'].includes(row.status)
                    ? (row.status as 'active' | 'pending' | 'inactive' | 'separated')
                    : 'active',
                separationDate: row.separationDate ? new Date(row.separationDate) : null,
                terminatedDate: row.terminatedDate ? new Date(row.terminatedDate) : null,
              }),
              rowNumber,
            });
          }
        }

        // Bulk insert new employees
        try {
          if (toInsert.length > 0) {
            const employees = toInsert.map((item) => item.employee);
            await this.employeeRepo.save(employees);
            successCount += toInsert.length;

            // Create linked user accounts (same as manual employee creation)
            for (const emp of employees) {
              if (emp.email) {
                await this.createLinkedUser(emp);
              }
            }
          }
        } catch (err) {
          errorCount += toInsert.length;
          /* istanbul ignore next - toInsert is guaranteed non-empty in bulk insert path */
          errors.push({
            row: toInsert[0]?.rowNumber || processedRows,
            error: `Bulk insert error: ${(err as Error).message}`,
          });
        }

        // Individual updates (still needed because each has different data)
        for (const { existing, row, rowNumber } of toUpdate) {
          try {
            // Capture old values for audit trail before mutation
            const oldValues = {
              firstName: existing.firstName,
              lastName: existing.lastName,
              email: existing.email,
              phone: existing.phone,
              department: existing.department,
              position: existing.position,
              companyCode: existing.companyCode,
              hireDate: existing.hireDate,
              officeLocation: existing.officeLocation,
              division: existing.division,
              businessUnit: existing.businessUnit,
              entity: existing.entity,
              status: existing.status,
              separationDate: existing.separationDate,
              terminatedDate: existing.terminatedDate,
            };

            const resolvedStatus =
              row.status && ['active', 'pending', 'inactive', 'separated'].includes(row.status)
                ? (row.status as 'active' | 'pending' | 'inactive' | 'separated')
                : existing.status;

            const newValues = {
              firstName: row.firstName,
              lastName: row.lastName,
              email: row.email ? row.email.toLowerCase().trim() : existing.email,
              phone: row.phone || existing.phone,
              department: row.department || existing.department,
              position: row.position || existing.position,
              companyCode: companyCode ?? existing.companyCode,
              hireDate: row.hireDate ? new Date(row.hireDate) : existing.hireDate,
              officeLocation: row.officeLocation || existing.officeLocation,
              division: row.division || existing.division,
              businessUnit: row.businessUnit || existing.businessUnit,
              entity: row.entity || existing.entity,
              status: resolvedStatus,
              separationDate: row.separationDate
                ? new Date(row.separationDate)
                : existing.separationDate,
              terminatedDate: row.terminatedDate
                ? new Date(row.terminatedDate)
                : existing.terminatedDate,
            };

            await this.employeeRepo.update(existing.id, newValues);

            // Audit log the bulk-import update (SYSTEM actor — no human initiator)
            await this.auditService.log({
              action: 'UPDATE',
              entityType: 'employee',
              entityId: existing.id,
              actorId: SYSTEM_ACTOR_ID,
              oldValue: oldValues,
              newValue: { ...newValues, source: 'bulk_import' },
            });

            successCount++;
          } catch (err) {
            errorCount++;
            errors.push({
              row: rowNumber,
              error: `Update error: ${(err as Error).message}`,
            });
          }
        }

        // Update progress periodically
        await this.importJobRepo.update(importJobId, {
          processedRows,
          successCount,
          errorCount,
          errors: errors.length > 0 ? errors.slice(-100) : null, // keep last 100 errors
        });

        // Report progress via BullMQ
        await job.updateProgress(Math.round((processedRows / rows.length) * 100));
      }

      // 4. Mark as completed
      await this.importJobRepo.update(importJobId, {
        status: 'completed',
        processedRows,
        successCount,
        errorCount,
        errors: errors.length > 0 ? errors.slice(-100) : null,
        completedAt: new Date(),
      });

      this.logger.log(
        `Import job ${importJobId} completed: ${successCount} success, ${errorCount} errors out of ${processedRows} rows`,
      );
    } catch (error) {
      // Mark as failed
      await this.importJobRepo.update(importJobId, {
        status: 'failed',
        errors: [{ error: (error as Error).message }],
        completedAt: new Date(),
      });
      throw error;
    }
  }

  private async downloadFile(fileUrl: string): Promise<Buffer | null> {
    // Extract container and filename from URL
    // For local dev URLs like "local://imports/file.csv"
    if (fileUrl.startsWith('local://')) {
      const parts = fileUrl.replace('local://', '').split('/');
      const container = parts[0];
      const fileName = parts.slice(1).join('/');
      return this.blobService.downloadFile(fileName, container);
    }

    // For Azure Blob URLs, extract container and blob name
    // URL format: https://<account>.blob.core.windows.net/<container>/<blob>
    try {
      const url = new URL(fileUrl);
      const pathParts = url.pathname.split('/').filter(Boolean);
      if (pathParts.length >= 2) {
        const container = pathParts[0];
        const fileName = pathParts.slice(1).join('/');
        return this.blobService.downloadFile(fileName, container);
      }
    } catch {
      this.logger.warn(`Invalid file URL format: ${fileUrl}`);
    }

    return null;
  }

  private parseCsv(content: string): ParsedRow[] {
    const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return []; // need header + at least 1 data row

    const headers = this.parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, '_'));

    return lines.slice(1).map((line) => {
      const values = this.parseCsvLine(line);
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = values[i] || '';
      });

      return {
        employeeNumber: row['employee_number'] || row['employee_id'] || row['id'] || undefined,
        firstName: row['first_name'] || row['firstname'] || '',
        lastName: row['last_name'] || row['lastname'] || '',
        email: row['email'] || undefined,
        phone: row['phone'] || row['phone_number'] || undefined,
        department: row['department'] || undefined,
        position: row['position'] || row['job_title'] || undefined,
        hireDate: row['hire_date'] || row['hiredate'] || undefined,
        officeLocation:
          row['work_location'] || row['office_location'] || row['location'] || undefined,
        division: row['division'] || undefined,
        businessUnit: row['business_unit'] || row['businessunit'] || undefined,
        entity: row['entity'] || undefined,
        status: row['status'] || undefined,
        separationDate: row['separation_date'] || row['separationdate'] || undefined,
        terminatedDate:
          row['terminated_date'] || row['terminateddate'] || row['termination_date'] || undefined,
      };
    });
  }

  private parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }

  private validateRow(row: ParsedRow, rowNumber: number): { error?: string } {
    if (!row.firstName) {
      return { error: `Row ${rowNumber}: Missing first name` };
    }
    if (!row.lastName) {
      return { error: `Row ${rowNumber}: Missing last name` };
    }
    if (!row.email) {
      return { error: `Row ${rowNumber}: Missing email` };
    }
    if (!this.isValidEmail(row.email)) {
      return { error: `Row ${rowNumber}: Invalid email format` };
    }
    if (!isSubaddressAllowed(row.email)) {
      return {
        error: `Row ${rowNumber}: Email sub-addressing (+) is only permitted for @powervisioneap.com addresses`,
      };
    }
    if (!row.hireDate) {
      return { error: `Row ${rowNumber}: Missing hire date` };
    }
    if (isNaN(Date.parse(row.hireDate))) {
      return { error: `Row ${rowNumber}: Invalid hire date format "${row.hireDate}"` };
    }
    if (row.separationDate && isNaN(Date.parse(row.separationDate))) {
      return {
        error: `Row ${rowNumber}: Invalid separation date format "${row.separationDate}"`,
      };
    }
    if (row.terminatedDate && isNaN(Date.parse(row.terminatedDate))) {
      return {
        error: `Row ${rowNumber}: Invalid terminated date format "${row.terminatedDate}"`,
      };
    }
    if (row.status && !['active', 'pending', 'inactive', 'separated'].includes(row.status)) {
      return {
        error: `Row ${rowNumber}: Invalid status "${row.status}". Must be one of: active, pending, inactive, separated`,
      };
    }
    return {};
  }

  private isValidEmail(email: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  /**
   * Create a linked user account for a bulk-imported employee.
   * Mirrors EmployeesService.createLinkedUser() — looks up the Regular_User role,
   * calls UsersService.create() (auto-generates temp password + queues welcome email).
   * Non-fatal: logs errors but never fails the import row.
   */
  private async createLinkedUser(employee: Employee): Promise<void> {
    try {
      const employeeRole = await this.roleRepo.findOne({
        where: { name: EMPLOYEE_ROLE_NAME, deletedAt: IsNull() },
      });
      if (!employeeRole) {
        this.logger.warn(
          `Skipping user creation for ${employee.email}: role "${EMPLOYEE_ROLE_NAME}" not found`,
        );
        return;
      }

      await this.usersService.create(
        {
          email: employee.email!,
          firstName: employee.firstName,
          lastName: employee.lastName,
          roleId: employeeRole.id,
          isActive: true,
          accountId: employee.accountId,
        },
        SYSTEM_ACTOR_ID,
      );
    } catch (err) {
      if (err instanceof ConflictException) {
        // User already exists — reinvite with fresh credentials
        this.logger.log(`User already exists for ${employee.email} — resending credentials`);
        try {
          await this.usersService.reinvite(employee.email!);
        } catch (reinviteErr) {
          this.logger.warn(
            `Reinvite failed for ${employee.email}: ${(reinviteErr as Error).message}`,
          );
        }
        return;
      }
      this.logger.warn(`User creation failed for ${employee.email}: ${(err as Error).message}`);
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<ImportJobData>, error: Error) {
    this.logger.error(`Import job ${job.id} failed: ${error.message}`);

    if (job.attemptsMade >= (job.opts.attempts ?? 1)) {
      await this.deadLetterService.sendToDeadLetter(
        'import',
        job.id ?? '',
        job.data,
        error.message,
      );
    }
  }
}
