import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { ProfileService } from './profile.service';
import { Employee, Dependent, Contract, Session } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createEmployee, createContract, resetFixtures } from '../../../test/utils/fixtures';

describe('ProfileService', () => {
  let service: ProfileService;
  let employeeRepo: ReturnType<typeof createMockRepository>;
  let dependentRepo: ReturnType<typeof createMockRepository>;
  let contractRepo: ReturnType<typeof createMockRepository>;
  let sessionRepo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    resetFixtures();
    employeeRepo = createMockRepository();
    dependentRepo = createMockRepository();
    contractRepo = createMockRepository();
    sessionRepo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProfileService,
        { provide: getRepositoryToken(Employee), useValue: employeeRepo },
        { provide: getRepositoryToken(Dependent), useValue: dependentRepo },
        { provide: getRepositoryToken(Contract), useValue: contractRepo },
        { provide: getRepositoryToken(Session), useValue: sessionRepo },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<ProfileService>(ProfileService);
  });

  describe('getProfile', () => {
    it('should return shaped profile with account info', async () => {
      const account = { id: 'acc-1', name: 'Acme', logoUrl: 'logo.png', brandColor: '#123456' };
      const employee = createEmployee({
        id: 'emp-1',
        nickname: 'Tester',
        avatarUrl: 'avatar.png',
        account,
      });
      employeeRepo.findOne.mockResolvedValue(employee);

      const result = await service.getProfile('emp-1');

      expect(result).toEqual({
        id: 'emp-1',
        firstName: employee.firstName,
        lastName: employee.lastName,
        nickname: 'Tester',
        email: employee.email,
        phone: employee.phone,
        employeeNumber: employee.employeeNumber,
        department: employee.department,
        position: employee.position,
        gender: employee.gender,
        dateOfBirth: employee.dateOfBirth,
        civilStatus: employee.civilStatus,
        avatarUrl: 'avatar.png',
        emergencyContactName: employee.emergencyContactName,
        emergencyContactPhone: employee.emergencyContactPhone,
        account: {
          id: 'acc-1',
          name: 'Acme',
          logoUrl: 'logo.png',
          brandColor: '#123456',
        },
      });
      expect(employeeRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'emp-1', deletedAt: expect.anything() },
        relations: ['account'],
      });
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.getProfile('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateProfile', () => {
    it('should update allowed fields and audit', async () => {
      const employee = createEmployee({ id: 'emp-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue({ ...employee, nickname: 'Nick' });

      const dto = { nickname: 'Nick', phone: '+639171111111' };
      await service.updateProfile('emp-1', dto);

      expect(employeeRepo.save).toHaveBeenCalled();
      expect(employee.nickname).toBe('Nick');
      expect(employee.phone).toBe('+639171111111');
      expect(employee.updatedBy).toBe('emp-1');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'employee',
        entityId: 'emp-1',
        actorId: 'emp-1',
        newValue: dto,
      });
    });

    it('should update dateOfBirth as Date', async () => {
      const employee = createEmployee({ id: 'emp-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { dateOfBirth: '1990-01-15' } as any);

      expect(employee.dateOfBirth).toBeInstanceOf(Date);
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.updateProfile('missing', {})).rejects.toThrow(NotFoundException);
    });

    it('should not modify fields not in dto', async () => {
      const employee = createEmployee({ id: 'emp-1', nickname: 'Original' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { phone: '+639172222222' });

      expect(employee.nickname).toBe('Original');
      expect(employee.phone).toBe('+639172222222');
    });

    it('should update gender when provided', async () => {
      const employee = createEmployee({ id: 'emp-1', gender: 'male' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { gender: 'female' });

      expect(employee.gender).toBe('female');
    });

    it('should update civilStatus when provided', async () => {
      const employee = createEmployee({ id: 'emp-1', civilStatus: 'single' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { civilStatus: 'married' });

      expect(employee.civilStatus).toBe('married');
    });

    it('should update emergencyContactName when provided', async () => {
      const employee = createEmployee({ id: 'emp-1', emergencyContactName: 'Old Name' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { emergencyContactName: 'New Name' });

      expect(employee.emergencyContactName).toBe('New Name');
    });

    it('should update emergencyContactPhone when provided', async () => {
      const employee = createEmployee({ id: 'emp-1', emergencyContactPhone: '+639171111111' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', { emergencyContactPhone: '+639172222222' });

      expect(employee.emergencyContactPhone).toBe('+639172222222');
    });

    it('should handle updating multiple fields at once', async () => {
      const employee = createEmployee({ id: 'emp-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      await service.updateProfile('emp-1', {
        nickname: 'Nick',
        phone: '+639171111111',
        gender: 'male',
        civilStatus: 'married',
        emergencyContactName: 'Emergency Contact',
        emergencyContactPhone: '+639172222222',
      });

      expect(employee.nickname).toBe('Nick');
      expect(employee.phone).toBe('+639171111111');
      expect(employee.gender).toBe('male');
      expect(employee.civilStatus).toBe('married');
      expect(employee.emergencyContactName).toBe('Emergency Contact');
      expect(employee.emergencyContactPhone).toBe('+639172222222');
    });
  });

  describe('updateAvatar', () => {
    it('should update avatarUrl and save', async () => {
      const employee = createEmployee({ id: 'emp-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue({ ...employee, avatarUrl: 'new-avatar.png' });

      await service.updateAvatar('emp-1', 'new-avatar.png');

      expect(employee.avatarUrl).toBe('new-avatar.png');
      expect(employee.updatedBy).toBe('emp-1');
      expect(employeeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'employee',
          entityId: 'emp-1',
          actorId: 'emp-1',
          newValue: { avatarUrl: 'new-avatar.png' },
        }),
      );
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.updateAvatar('missing', 'url')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getEapCoverage', () => {
    it('should return coverage with active contract', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      const contract = createContract({
        accountId: 'acc-1',
        sessionLimit: 10,
        programType: 'standard',
        dependentsIncluded: true,
      });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(contract);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(3),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      const result = await service.getEapCoverage('emp-1');

      expect(result).toEqual({
        hasActiveCoverage: true,
        contractStartDate: contract.startDate,
        contractEndDate: contract.endDate,
        programType: 'standard',
        dependentsIncluded: true,
        sessionLimit: 10,
        sessionsUsed: 3,
        sessionsRemaining: 7,
      });
    });

    it('should return no coverage when no active contract', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(null);

      const result = await service.getEapCoverage('emp-1');

      expect(result).toEqual({
        hasActiveCoverage: false,
        sessionsUsed: 0,
        sessionsRemaining: 0,
        sessionLimit: 0,
      });
    });

    it('should return 0 remaining when all sessions used', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      const contract = createContract({ accountId: 'acc-1', sessionLimit: 5 });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(contract);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(7),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      const result = await service.getEapCoverage('emp-1');

      expect(result.sessionsRemaining).toBe(0);
      expect(result.sessionsUsed).toBe(7);
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.getEapCoverage('missing')).rejects.toThrow(NotFoundException);
    });

    it('should handle contract with null sessionLimit as 0', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      const contract = createContract({
        accountId: 'acc-1',
        sessionLimit: null,
        programType: 'standard',
        dependentsIncluded: true,
      });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(contract);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      const result = await service.getEapCoverage('emp-1');

      expect(result.sessionLimit).toBe(0);
      expect(result.sessionsRemaining).toBe(0);
    });

    it('should query for completed and scheduled sessions', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      const contract = createContract({ accountId: 'acc-1', sessionLimit: 10 });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(contract);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      await service.getEapCoverage('emp-1');

      expect(qb.andWhere).toHaveBeenCalledWith('session.status IN (:...statuses)', {
        statuses: ['completed', 'scheduled'],
      });
    });
  });

  describe('getDependents', () => {
    it('should return active dependents sorted by firstName', async () => {
      const dependents = [
        { id: 'd1', firstName: 'Alice', employeeId: 'emp-1' },
        { id: 'd2', firstName: 'Bob', employeeId: 'emp-1' },
      ];
      dependentRepo.find.mockResolvedValue(dependents);

      const result = await service.getDependents('emp-1');

      expect(result).toEqual(dependents);
      expect(dependentRepo.find).toHaveBeenCalledWith({
        where: { employeeId: 'emp-1', isActive: true, deletedAt: expect.anything() },
        order: { firstName: 'ASC' },
      });
    });

    it('should return empty array when no dependents', async () => {
      dependentRepo.find.mockResolvedValue([]);

      const result = await service.getDependents('emp-1');

      expect(result).toEqual([]);
    });
  });

  describe('generateDependentCode', () => {
    it('should generate registration code with 72-hour expiry', async () => {
      const dependent = { id: 'dep-1', employeeId: 'emp-1', isActive: true };
      dependentRepo.findOne.mockResolvedValue(dependent);
      dependentRepo.save.mockImplementation((entity) => Promise.resolve(entity));

      const result = await service.generateDependentCode('emp-1', 'dep-1');

      expect(result.registrationCode).toBeDefined();
      expect(typeof result.registrationCode).toBe('string');
      expect(result.registrationCode).toHaveLength(10); // 5 bytes × 2 hex chars, uniform distribution
      expect(result.expiresAt).toBeInstanceOf(Date);

      // Verify expiry is approximately 72 hours from now
      const hoursDiff = (result.expiresAt!.getTime() - Date.now()) / (1000 * 60 * 60);
      expect(hoursDiff).toBeGreaterThan(71);
      expect(hoursDiff).toBeLessThan(73);

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'GENERATE_CODE',
          entityType: 'dependent',
          entityId: 'dep-1',
          actorId: 'emp-1',
        }),
      );
    });

    it('should throw NotFoundException if dependent not found', async () => {
      dependentRepo.findOne.mockResolvedValue(null);

      await expect(service.generateDependentCode('emp-1', 'missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should search with correct filters', async () => {
      const dependent = { id: 'dep-1', employeeId: 'emp-1', isActive: true };
      dependentRepo.findOne.mockResolvedValue(dependent);
      dependentRepo.save.mockImplementation((entity) => Promise.resolve(entity));

      await service.generateDependentCode('emp-1', 'dep-1');

      expect(dependentRepo.findOne).toHaveBeenCalledWith({
        where: {
          id: 'dep-1',
          employeeId: 'emp-1',
          isActive: true,
          deletedAt: expect.anything(),
        },
      });
    });
  });

  describe('removeAvatar', () => {
    it('should set avatarUrl to null and audit', async () => {
      const employee = createEmployee({ id: 'emp-1', avatarUrl: 'old-avatar.png' });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      const result = await service.removeAvatar('emp-1');

      expect(employee.avatarUrl).toBeNull();
      expect(employee.updatedBy).toBe('emp-1');
      expect(employeeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'employee' }),
      );
      expect(result).toEqual({ message: 'Avatar removed' });
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.removeAvatar('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('deleteDependent', () => {
    it('should soft delete dependent and audit', async () => {
      const dependent = { id: 'dep-1', employeeId: 'emp-1', isActive: true, deletedAt: null };
      dependentRepo.findOne.mockResolvedValue(dependent);
      dependentRepo.save.mockResolvedValue(dependent);

      const result = await service.deleteDependent('emp-1', 'dep-1');

      expect(dependent.deletedAt).toBeInstanceOf(Date);
      expect(dependent.isActive).toBe(false);
      expect(dependentRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'DELETE', entityType: 'dependent', entityId: 'dep-1' }),
      );
      expect(result).toEqual({ message: 'Dependent removed' });
    });

    it('should throw NotFoundException if dependent not found', async () => {
      dependentRepo.findOne.mockResolvedValue(null);

      await expect(service.deleteDependent('emp-1', 'missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('changePassword', () => {
    it('should change password when current password is correct', async () => {
      const hashedPassword = await bcrypt.hash('OldPass1!', 10);
      const employee = createEmployee({ id: 'emp-1', passwordHash: hashedPassword });

      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(employee),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);
      employeeRepo.save.mockResolvedValue(employee);

      const result = await service.changePassword('emp-1', 'OldPass1!', 'NewPass2@');

      expect(employeeRepo.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PASSWORD_CHANGED' }),
      );
      expect(result).toEqual({ message: 'Password changed successfully' });
    });

    it('should throw BadRequestException when current password is incorrect', async () => {
      const hashedPassword = await bcrypt.hash('CorrectPass1!', 10);
      const employee = createEmployee({ id: 'emp-1', passwordHash: hashedPassword });

      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(employee),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);

      await expect(service.changePassword('emp-1', 'WrongPass1!', 'NewPass2@')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException when no password hash set', async () => {
      const employee = createEmployee({ id: 'emp-1', passwordHash: null });

      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(employee),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);

      await expect(service.changePassword('emp-1', 'any', 'NewPass2@')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if employee not found', async () => {
      const qb = {
        addSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      employeeRepo.createQueryBuilder.mockReturnValue(qb as any);

      await expect(service.changePassword('missing', 'any', 'NewPass2@')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateNotificationPreferences', () => {
    it('should merge new preferences with existing ones', async () => {
      const employee = createEmployee({
        id: 'emp-1',
        notificationPreferences: { chatMessages: true, bookingReminders: false },
      });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      const result = await service.updateNotificationPreferences('emp-1', {
        bookingReminders: true,
        sessionUpdates: true,
      });

      expect(result.notificationPreferences).toEqual({
        chatMessages: true,
        bookingReminders: true,
        sessionUpdates: true,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityType: 'employee' }),
      );
    });

    it('should create preferences when none exist', async () => {
      const employee = createEmployee({ id: 'emp-1', notificationPreferences: null });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      const result = await service.updateNotificationPreferences('emp-1', {
        chatMessages: false,
      });

      expect(result.notificationPreferences).toEqual({ chatMessages: false });
    });

    it('should update assessmentReminders and generalAnnouncements when provided', async () => {
      const employee = createEmployee({
        id: 'emp-1',
        notificationPreferences: { chatMessages: true },
      });
      employeeRepo.findOne.mockResolvedValue(employee);
      employeeRepo.save.mockResolvedValue(employee);

      const result = await service.updateNotificationPreferences('emp-1', {
        assessmentReminders: true,
        generalAnnouncements: false,
      });

      expect(result.notificationPreferences).toEqual({
        chatMessages: true,
        assessmentReminders: true,
        generalAnnouncements: false,
      });
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateNotificationPreferences('missing', { chatMessages: true }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getUsageSummary', () => {
    it('should return usage summary with active contract', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      const contract = createContract({
        accountId: 'acc-1',
        sessionLimit: 10,
        endDate: new Date('2026-12-31'),
      });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(contract);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest
          .fn()
          .mockResolvedValueOnce(5) // completed
          .mockResolvedValueOnce(2) // scheduled
          .mockResolvedValueOnce(1), // cancelled
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      const result = await service.getUsageSummary('emp-1');

      expect(result.sessionsCompleted).toBe(5);
      expect(result.sessionsScheduled).toBe(2);
      expect(result.sessionsCancelled).toBe(1);
      expect(result.totalUsed).toBe(7);
      expect(result.sessionLimit).toBe(10);
      expect(result.sessionsRemaining).toBe(3);
      expect(result.hasActiveCoverage).toBe(true);
    });

    it('should return zero remaining when no contract', async () => {
      const employee = createEmployee({ id: 'emp-1', accountId: 'acc-1' });
      employeeRepo.findOne.mockResolvedValue(employee);
      contractRepo.findOne.mockResolvedValue(null);

      const qb = {
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      };
      sessionRepo.createQueryBuilder.mockReturnValue(qb as any);

      const result = await service.getUsageSummary('emp-1');

      expect(result.hasActiveCoverage).toBe(false);
      expect(result.sessionLimit).toBe(0);
      expect(result.sessionsRemaining).toBe(0);
    });

    it('should throw NotFoundException if employee not found', async () => {
      employeeRepo.findOne.mockResolvedValue(null);

      await expect(service.getUsageSummary('missing')).rejects.toThrow(NotFoundException);
    });
  });
});
