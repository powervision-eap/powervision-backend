import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Repository, IsNull } from 'typeorm';
import { Employee } from '@/database/entities';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeCountsByStatusDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class EmployeesService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectQueue('email')
    private readonly emailQueue: Queue,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateEmployeeDto, actorId: string): Promise<Employee> {
    // Duplicate email guard (partial unique index: email IS NOT NULL AND deleted_at IS NULL)
    if (dto.email) {
      const normalizedEmail = dto.email.toLowerCase().trim();
      const emailExists = await this.employeeRepository.findOne({
        where: { email: normalizedEmail, deletedAt: IsNull() },
      });
      if (emailExists) {
        throw new ConflictException('An employee with this email address already exists');
      }
    }

    // Duplicate employee number guard (scoped to same account)
    const empNumExists = await this.employeeRepository.findOne({
      where: { employeeNumber: dto.employeeNumber, accountId: dto.accountId, deletedAt: IsNull() },
    });
    if (empNumExists) {
      throw new ConflictException('This employee ID is already used in this company');
    }

    const employee = this.employeeRepository.create({
      ...dto,
      email: dto.email?.toLowerCase().trim(),
      createdBy: actorId,
    });

    const saved = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'employee',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<Employee>> {
    const [data, total] = await this.employeeRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<Employee> {
    const employee = await this.employeeRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });

    if (!employee) {
      throw new NotFoundException(`Employee ${id} not found`);
    }

    return employee;
  }

  async findByAccountId(
    accountId: string,
    page = 1,
    limit = 20,
  ): Promise<PaginatedResponseDto<Employee>> {
    const [data, total] = await this.employeeRepository.findAndCount({
      where: { accountId, deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findPending(page = 1, limit = 20): Promise<PaginatedResponseDto<Employee>> {
    const [data, total] = await this.employeeRepository.findAndCount({
      where: { status: 'pending', deletedAt: IsNull() },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async update(id: string, dto: UpdateEmployeeDto, actorId: string): Promise<Employee> {
    const employee = await this.findById(id);

    // Email conflict guard — exclude self so a no-op email update does not self-conflict
    if (dto.email) {
      const normalizedEmail = dto.email.toLowerCase().trim();
      const emailConflict = await this.employeeRepository.findOne({
        where: { email: normalizedEmail, deletedAt: IsNull() },
      });
      if (emailConflict && emailConflict.id !== id) {
        throw new ConflictException('An employee with this email address already exists');
      }
    }

    // Clone before mutation so audit oldValue reflects pre-update state
    const oldEmployee = { ...employee };

    const updateData = { ...dto };
    if (updateData.email) updateData.email = updateData.email.toLowerCase().trim();
    Object.assign(employee, updateData, { updatedBy: actorId });
    const updated = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: id,
      actorId,
      oldValue: oldEmployee,
      newValue: updated,
    });

    return updated;
  }

  async approve(id: string, actorId: string): Promise<Employee> {
    const employee = await this.findById(id);

    if (employee.status === 'active') {
      throw new NotFoundException(`Employee ${id} is already approved`);
    }

    employee.status = 'active';
    employee.approvedAt = new Date();
    employee.approvedBy = actorId;
    employee.updatedBy = actorId;

    const updated = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: id,
      actorId,
      oldValue: { status: 'pending' },
      newValue: { status: 'active', approvedAt: updated.approvedAt, approvedBy: actorId },
    });

    return updated;
  }

  async getCountsByAccount(accountId: string): Promise<EmployeeCountsByStatusDto> {
    const rows = await this.employeeRepository
      .createQueryBuilder('e')
      .select('e.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('e.account_id = :accountId', { accountId })
      .andWhere('e.deleted_at IS NULL')
      .groupBy('e.status')
      .getRawMany<{ status: string; count: string }>();

    const countMap = new Map(rows.map((r) => [r.status, parseInt(r.count, 10)]));

    const active = countMap.get('active') ?? 0;
    const separated = countMap.get('separated') ?? 0;
    const inactive = countMap.get('inactive') ?? 0;
    const pending = countMap.get('pending') ?? 0;

    return {
      active,
      separated,
      inactive,
      pending,
      total: active + separated + inactive + pending,
    };
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const employee = await this.findById(id);
    await this.employeeRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'employee',
      entityId: id,
      actorId,
      oldValue: employee,
    });
  }

  /**
   * Queue a welcome/credential email for the employee via BullMQ.
   * Uses the 'welcome_email' template code. PII is NOT included in the job payload;
   * the email worker resolves the employee details server-side by employeeId.
   */
  async triggerCredentialEmail(id: string, actorId: string): Promise<{ queued: boolean }> {
    await this.findById(id); // throws 404 if not found

    await this.emailQueue.add('send_employee_credentials', { employeeId: id });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: id,
      actorId,
      newValue: { action: 'credentials_email_queued' },
    });

    return { queued: true };
  }
}
