import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository, IsNull, FindOptionsWhere } from 'typeorm';
import { Employee, Account, Role } from '@/database/entities';
import { CreateEmployeeDto, UpdateEmployeeDto, EmployeeCountsByStatusDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { UsersService } from '../users/users.service';
import { PaginatedResponseDto } from '@/common/dto';
import { EMPLOYEE_ROLE_NAME } from '@/common/constants/system.constants';

/** Maximum attempts to find a collision-free auto-generated employee number. */
const MAX_AUTO_GEN_ATTEMPTS = 3;

/** Minimum seconds between resend-invite calls for the same employee. */
const RESEND_COOLDOWN_SECONDS = 60;

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  /** In-memory cooldown tracker: employeeId → last send timestamp (epoch ms). */
  private readonly lastCredentialSend = new Map<string, number>();

  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly auditService: AuditService,
    private readonly usersService: UsersService,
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

    // Resolve employee number — user-supplied (checked once) or auto-generated (retried up to MAX_AUTO_GEN_ATTEMPTS)
    const resolvedEmployeeNumber = await this.resolveEmployeeNumber(
      dto.employeeNumber,
      dto.accountId,
    );

    // Look up account to auto-populate companyCode (always overrides any client-supplied value)
    const account = await this.accountRepository.findOne({ where: { id: dto.accountId } });
    if (!account) {
      throw new NotFoundException(`Account ${dto.accountId} not found`);
    }

    const employee = this.employeeRepository.create({
      ...dto,
      employeeNumber: resolvedEmployeeNumber,
      email: dto.email?.toLowerCase().trim(),
      companyCode: account.companyCode,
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

    // Create a linked user account so the employee can log in.
    // UsersService.create() with no password auto-generates a temp password
    // and queues the welcome email — same pattern as POC creation.
    if (saved.email) {
      await this.createLinkedUser(saved, actorId);
    }

    return saved;
  }

  async findAll(
    page = 1,
    limit = 20,
    search?: string,
    accountId?: string,
    status?: string,
  ): Promise<PaginatedResponseDto<Employee>> {
    if (search) {
      const term = `%${search}%`;
      const baseWhere = accountId
        ? 'e.account_id = :accountId AND e.deleted_at IS NULL'
        : 'e.deleted_at IS NULL';
      const qb = this.employeeRepository
        .createQueryBuilder('e')
        .where(baseWhere, { accountId })
        .andWhere(
          '(e.first_name ILIKE :term OR e.last_name ILIKE :term OR e.email ILIKE :term OR e.employee_number ILIKE :term)',
          { term },
        );
      if (status) qb.andWhere('e.status = :status', { status });
      const [data, total] = await qb
        .skip((page - 1) * limit)
        .take(limit)
        .orderBy('e.created_at', 'DESC')
        .getManyAndCount();
      return new PaginatedResponseDto(data, total, page, limit);
    }

    const where: FindOptionsWhere<Employee> = { deletedAt: IsNull() };
    if (accountId) where.accountId = accountId;
    if (status) where.status = status;

    const [data, total] = await this.employeeRepository.findAndCount({
      where,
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

    // If the employee is being reassigned to a different account, refresh companyCode.
    // Stored separately (not in updateData) because the DTO type is `string | undefined`
    // while the entity accepts `string | null`; keeping null intact ensures TypeORM
    // writes an explicit NULL rather than skipping the column.
    let resolvedCompanyCode: string | null | undefined;
    if (updateData.accountId && updateData.accountId !== employee.accountId) {
      const newAccount = await this.accountRepository.findOne({
        where: { id: updateData.accountId },
      });
      if (!newAccount) {
        throw new NotFoundException(`Account ${updateData.accountId} not found`);
      }
      resolvedCompanyCode = newAccount.companyCode; // may be null — intentional clear
    }

    Object.assign(employee, updateData, { updatedBy: actorId });
    // Apply after Object.assign so null explicitly clears the field in DB
    if (resolvedCompanyCode !== undefined) {
      employee.companyCode = resolvedCompanyCode;
    }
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
   * Resolve the final employee number for a create operation.
   *
   * - **User-supplied**: checked once; throws a specific "already used" conflict.
   * - **Auto-generated**: retried up to MAX_AUTO_GEN_ATTEMPTS times on collision;
   *   throws an "allocation failed" conflict on exhaustion (practically impossible,
   *   but avoids a confusing "already used" message for a number the caller never chose).
   */
  private async resolveEmployeeNumber(
    provided: string | undefined,
    accountId: string,
  ): Promise<string> {
    if (provided) {
      const exists = await this.employeeRepository.findOne({
        where: { employeeNumber: provided, accountId, deletedAt: IsNull() },
      });
      if (exists) {
        throw new ConflictException('This employee ID is already used in this company');
      }
      return provided;
    }

    for (let attempt = 1; attempt <= MAX_AUTO_GEN_ATTEMPTS; attempt++) {
      const candidate = this.generateEmployeeNumber();
      const exists = await this.employeeRepository.findOne({
        where: { employeeNumber: candidate, accountId, deletedAt: IsNull() },
      });
      if (!exists) return candidate;
    }

    throw new ConflictException('Could not allocate a unique employee ID; please try again');
  }

  /**
   * Generate a globally-unique employee number for quick registration.
   * Format: EMP-{8 hex chars upper-cased} — 16^8 ≈ 4.3B keyspace; DB UNIQUE constraint
   * is the final collision safety net.
   */
  private generateEmployeeNumber(): string {
    return `EMP-${randomUUID().slice(0, 8).toUpperCase()}`;
  }

  /**
   * Re-send welcome/credential email for an existing employee.
   * Creates a new user account (with fresh temp password) if one doesn't exist,
   * or resets credentials if the user already exists.
   *
   * Enforces a 60-second cooldown per employee to prevent spam.
   */
  async triggerCredentialEmail(
    id: string,
    actorId: string,
  ): Promise<{ queued: boolean; cooldownSeconds: number }> {
    const employee = await this.findById(id); // throws 404 if not found

    if (!employee.email) {
      throw new BadRequestException('Cannot send credentials — employee has no email address.');
    }

    // Cooldown check — prevent rapid resends
    const lastSend = this.lastCredentialSend.get(id);
    if (lastSend) {
      const elapsed = (Date.now() - lastSend) / 1000;
      const remaining = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsed);
      if (remaining > 0) {
        throw new BadRequestException(
          `Please wait ${remaining} seconds before resending the invite.`,
        );
      }
    }

    await this.createLinkedUser(employee, actorId);

    // Record send time for cooldown
    this.lastCredentialSend.set(id, Date.now());

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: id,
      actorId,
      newValue: { action: 'credentials_email_queued' },
    });

    return { queued: true, cooldownSeconds: RESEND_COOLDOWN_SECONDS };
  }

  /**
   * Create a linked user account for an employee so they can log in.
   *
   * Mirrors the POC creation pattern:
   * 1. Look up the Employee role (Regular_User)
   * 2. Call usersService.create() WITHOUT a password
   * 3. UsersService auto-generates a temp password and queues the welcome email
   *
   * If the user already exists (duplicate email), logs a warning but does NOT
   * throw — the employee record is still valid.
   */
  private async createLinkedUser(employee: Employee, actorId: string): Promise<void> {
    const employeeRole = await this.roleRepository.findOne({
      where: { name: EMPLOYEE_ROLE_NAME, deletedAt: IsNull() },
    });
    if (!employeeRole) {
      this.logger.error(
        `Employee user creation failed: role "${EMPLOYEE_ROLE_NAME}" not found. ` +
          'Ensure database seeds have been run.',
      );
      // Non-fatal for employee creation — the employee record is saved,
      // but they won't receive credentials until the role is seeded.
      return;
    }

    try {
      await this.usersService.create(
        {
          email: employee.email!,
          firstName: employee.firstName,
          lastName: employee.lastName,
          roleId: employeeRole.id,
          isActive: true,
          accountId: employee.accountId,
        },
        actorId,
      );
    } catch (err) {
      if (err instanceof ConflictException) {
        // User already exists — reset temp password and resend welcome email.
        this.logger.log(
          `User account already exists for employee ${employee.id} (${employee.email}). ` +
            'Resetting credentials and resending welcome email.',
        );
        await this.usersService.reinvite(employee.email!);
        return;
      }
      // Unexpected error — log but don't fail the employee creation
      this.logger.error(
        `Failed to create user account for employee ${employee.id}: ${(err as Error).message}`,
      );
    }
  }
}
