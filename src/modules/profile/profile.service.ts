import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Employee, Dependent, Contract, Session } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { UpdateProfileDto, UpdateNotificationPreferencesDto } from './dto';

@Injectable()
export class ProfileService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(Dependent)
    private readonly dependentRepository: Repository<Dependent>,
    @InjectRepository(Contract)
    private readonly contractRepository: Repository<Contract>,
    @InjectRepository(Session)
    private readonly sessionRepository: Repository<Session>,
    private readonly auditService: AuditService,
  ) {}

  async getProfile(employeeId: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
      relations: ['account'],
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    return {
      id: employee.id,
      firstName: employee.firstName,
      lastName: employee.lastName,
      nickname: employee.nickname,
      email: employee.email,
      phone: employee.phone,
      employeeNumber: employee.employeeNumber,
      department: employee.department,
      position: employee.position,
      gender: employee.gender,
      dateOfBirth: employee.dateOfBirth,
      civilStatus: employee.civilStatus,
      avatarUrl: employee.avatarUrl,
      emergencyContactName: employee.emergencyContactName,
      emergencyContactPhone: employee.emergencyContactPhone,
      account: {
        id: employee.account.id,
        name: employee.account.name,
        logoUrl: employee.account.logoUrl,
        brandColor: employee.account.brandColor,
      },
    };
  }

  async updateProfile(employeeId: string, dto: UpdateProfileDto) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (dto.nickname !== undefined) employee.nickname = dto.nickname;
    if (dto.phone !== undefined) employee.phone = dto.phone;
    if (dto.gender !== undefined) employee.gender = dto.gender;
    if (dto.dateOfBirth !== undefined) employee.dateOfBirth = new Date(dto.dateOfBirth);
    if (dto.civilStatus !== undefined) employee.civilStatus = dto.civilStatus;
    if (dto.emergencyContactName !== undefined)
      employee.emergencyContactName = dto.emergencyContactName;
    if (dto.emergencyContactPhone !== undefined)
      employee.emergencyContactPhone = dto.emergencyContactPhone;
    employee.updatedBy = employeeId;

    const saved = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: employeeId,
      actorId: employeeId,
      newValue: dto,
    });

    return saved;
  }

  async updateAvatar(employeeId: string, avatarUrl: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    employee.avatarUrl = avatarUrl;
    employee.updatedBy = employeeId;

    const saved = await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: employeeId,
      actorId: employeeId,
      newValue: { avatarUrl },
    });

    return saved;
  }

  async getEapCoverage(employeeId: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    const contract = await this.contractRepository.findOne({
      where: { accountId: employee.accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });

    if (!contract) {
      return {
        hasActiveCoverage: false,
        sessionsUsed: 0,
        sessionsRemaining: 0,
        sessionLimit: 0,
      };
    }

    // Count sessions used by this employee across all cases
    const sessionsUsed = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoin('cases', 'c', 'session.case_id = c.id')
      .where('c.employee_id = :employeeId', { employeeId })
      .andWhere('session.status IN (:...statuses)', { statuses: ['completed', 'scheduled'] })
      .andWhere('session.deleted_at IS NULL')
      .getCount();

    const limit = contract.sessionLimit || 0;

    return {
      hasActiveCoverage: true,
      contractStartDate: contract.startDate,
      contractEndDate: contract.endDate,
      programType: contract.programType,
      dependentsIncluded: contract.dependentsIncluded,
      sessionLimit: limit,
      sessionsUsed,
      sessionsRemaining: Math.max(0, limit - sessionsUsed),
    };
  }

  async getDependents(employeeId: string) {
    return this.dependentRepository.find({
      where: { employeeId, isActive: true, deletedAt: IsNull() },
      order: { firstName: 'ASC' },
    });
  }

  async generateDependentCode(employeeId: string, dependentId: string) {
    const dependent = await this.dependentRepository.findOne({
      where: { id: dependentId, employeeId, isActive: true, deletedAt: IsNull() },
    });
    if (!dependent) {
      throw new NotFoundException('Dependent not found');
    }

    // Generate a cryptographically secure time-limited registration code (valid for 72 hours).
    // 5 random bytes → 10 uppercase hex chars (40 bits of entropy, perfectly uniform distribution).
    const code = crypto.randomBytes(5).toString('hex').toUpperCase();
    dependent.registrationCode = code;
    dependent.registrationCodeExpiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

    const saved = await this.dependentRepository.save(dependent);

    await this.auditService.log({
      action: 'GENERATE_CODE',
      entityType: 'dependent',
      entityId: dependentId,
      actorId: employeeId,
      newValue: { expiresAt: saved.registrationCodeExpiresAt },
    });

    return {
      registrationCode: saved.registrationCode,
      expiresAt: saved.registrationCodeExpiresAt,
    };
  }

  async removeAvatar(employeeId: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    employee.avatarUrl = null;
    employee.updatedBy = employeeId;

    await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: employeeId,
      actorId: employeeId,
      newValue: { avatarUrl: null },
    });

    return { message: 'Avatar removed' };
  }

  async deleteDependent(employeeId: string, dependentId: string) {
    const dependent = await this.dependentRepository.findOne({
      where: { id: dependentId, employeeId, deletedAt: IsNull() },
    });
    if (!dependent) {
      throw new NotFoundException('Dependent not found');
    }

    dependent.deletedAt = new Date();
    dependent.isActive = false;

    await this.dependentRepository.save(dependent);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'dependent',
      entityId: dependentId,
      actorId: employeeId,
    });

    return { message: 'Dependent removed' };
  }

  async changePassword(employeeId: string, currentPassword: string, newPassword: string) {
    // Load employee with passwordHash (select: false field)
    const employee = await this.employeeRepository
      .createQueryBuilder('employee')
      .addSelect('employee.passwordHash')
      .where('employee.id = :employeeId', { employeeId })
      .andWhere('employee.deletedAt IS NULL')
      .getOne();

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (!employee.passwordHash) {
      throw new BadRequestException('No password set. Please use OTP login.');
    }

    const isValid = await bcrypt.compare(currentPassword, employee.passwordHash);
    if (!isValid) {
      throw new BadRequestException('Current password is incorrect');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    employee.passwordHash = passwordHash;
    employee.updatedBy = employeeId;

    await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'PASSWORD_CHANGED',
      entityType: 'employee',
      entityId: employeeId,
      actorId: employeeId,
    });

    return { message: 'Password changed successfully' };
  }

  async updateNotificationPreferences(employeeId: string, dto: UpdateNotificationPreferencesDto) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Merge with existing preferences (or create new)
    const existing = employee.notificationPreferences || {};
    const updated: Record<string, boolean> = { ...existing };

    if (dto.chatMessages !== undefined) updated.chatMessages = dto.chatMessages;
    if (dto.bookingReminders !== undefined) updated.bookingReminders = dto.bookingReminders;
    if (dto.sessionUpdates !== undefined) updated.sessionUpdates = dto.sessionUpdates;
    if (dto.assessmentReminders !== undefined)
      updated.assessmentReminders = dto.assessmentReminders;
    if (dto.generalAnnouncements !== undefined)
      updated.generalAnnouncements = dto.generalAnnouncements;

    employee.notificationPreferences = updated;
    employee.updatedBy = employeeId;

    await this.employeeRepository.save(employee);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'employee',
      entityId: employeeId,
      actorId: employeeId,
      newValue: { notificationPreferences: updated },
    });

    return { notificationPreferences: updated };
  }

  async getUsageSummary(employeeId: string) {
    const employee = await this.employeeRepository.findOne({
      where: { id: employeeId, deletedAt: IsNull() },
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    // Get active contract for this employee's account
    const contract = await this.contractRepository.findOne({
      where: { accountId: employee.accountId, status: 'active', deletedAt: IsNull() },
      order: { endDate: 'DESC' },
    });

    // Count sessions by status
    const sessionsCompleted = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoin('cases', 'c', 'session.case_id = c.id')
      .where('c.employee_id = :employeeId', { employeeId })
      .andWhere('session.status = :status', { status: 'completed' })
      .andWhere('session.deleted_at IS NULL')
      .getCount();

    const sessionsScheduled = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoin('cases', 'c', 'session.case_id = c.id')
      .where('c.employee_id = :employeeId', { employeeId })
      .andWhere('session.status = :status', { status: 'scheduled' })
      .andWhere('session.deleted_at IS NULL')
      .getCount();

    const sessionsCancelled = await this.sessionRepository
      .createQueryBuilder('session')
      .innerJoin('cases', 'c', 'session.case_id = c.id')
      .where('c.employee_id = :employeeId', { employeeId })
      .andWhere('session.status = :status', { status: 'cancelled' })
      .andWhere('session.deleted_at IS NULL')
      .getCount();

    const totalUsed = sessionsCompleted + sessionsScheduled;
    const limit = contract?.sessionLimit || 0;

    return {
      sessionsCompleted,
      sessionsScheduled,
      sessionsCancelled,
      totalUsed,
      sessionLimit: limit,
      sessionsRemaining: Math.max(0, limit - totalUsed),
      hasActiveCoverage: !!contract,
      contractEndDate: contract?.endDate || null,
    };
  }
}
