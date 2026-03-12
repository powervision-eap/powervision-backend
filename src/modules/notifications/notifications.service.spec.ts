import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { NotificationsService } from './notifications.service';
import { PushNotificationToken, Session } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import {
  createMockRepository,
  createMockQueue,
  createMockAuditService,
} from '../../../test/utils/test-helpers';
import { createSession } from '../../../test/utils/fixtures';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let tokenRepository: ReturnType<typeof createMockRepository>;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let notificationQueue: ReturnType<typeof createMockQueue>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    tokenRepository = createMockRepository();
    sessionRepository = createMockRepository();
    notificationQueue = createMockQueue();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        {
          provide: getRepositoryToken(PushNotificationToken),
          useValue: tokenRepository,
        },
        {
          provide: getRepositoryToken(Session),
          useValue: sessionRepository,
        },
        {
          provide: getQueueToken('notification'),
          useValue: notificationQueue,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('registerToken', () => {
    const employeeId = 'employee-uuid';
    const registerTokenDto = {
      token: 'expo-push-token-xyz',
      platform: 'ios' as const,
    };

    it('should successfully register new token', async () => {
      tokenRepository.update.mockResolvedValue({ affected: 0 });
      const savedToken = {
        id: 'token-uuid',
        employeeId,
        ...registerTokenDto,
        isActive: true,
        createdAt: new Date(),
      };
      tokenRepository.create.mockReturnValue({
        employeeId,
        platform: registerTokenDto.platform,
        token: registerTokenDto.token,
        isActive: true,
        createdBy: employeeId,
      });
      tokenRepository.save.mockResolvedValue(savedToken);

      const result = await service.registerToken(employeeId, registerTokenDto);

      expect(tokenRepository.update).toHaveBeenCalledWith(
        { employeeId, platform: 'ios', isActive: true },
        { isActive: false },
      );
      expect(tokenRepository.create).toHaveBeenCalledWith({
        employeeId,
        platform: registerTokenDto.platform,
        token: registerTokenDto.token,
        isActive: true,
        createdBy: employeeId,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'push_notification_token',
          entityId: savedToken.id,
          actorId: employeeId,
          newValue: { platform: registerTokenDto.platform },
        }),
      );
      expect(result).toEqual(savedToken);
    });

    it('should deactivate existing tokens before registering new one', async () => {
      tokenRepository.update.mockResolvedValue({ affected: 2 });
      const savedToken = {
        id: 'token-uuid',
        employeeId,
        ...registerTokenDto,
        isActive: true,
      };
      tokenRepository.create.mockReturnValue({
        employeeId,
        platform: registerTokenDto.platform,
        token: registerTokenDto.token,
        isActive: true,
        createdBy: employeeId,
      });
      tokenRepository.save.mockResolvedValue(savedToken);

      await service.registerToken(employeeId, registerTokenDto);

      expect(tokenRepository.update).toHaveBeenCalledWith(
        { employeeId, platform: 'ios', isActive: true },
        { isActive: false },
      );
      expect(tokenRepository.save).toHaveBeenCalled();
    });
  });

  describe('unregisterToken', () => {
    const employeeId = 'employee-uuid';
    const token = 'expo-push-token-xyz';

    it('should successfully unregister token', async () => {
      tokenRepository.update.mockResolvedValue({ affected: 1 });

      const result = await service.unregisterToken(employeeId, token);

      expect(tokenRepository.update).toHaveBeenCalledWith(
        { employeeId, token, isActive: true },
        { isActive: false },
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'push_notification_token',
          // entityId is null — no UUID available from a criteria-based update
          entityId: null,
          actorId: employeeId,
          newValue: { isActive: false },
        }),
      );
      expect(result).toEqual({ unregistered: true });
    });

    it('should not throw error if token not found', async () => {
      tokenRepository.update.mockResolvedValue({ affected: 0 });

      await expect(service.unregisterToken(employeeId, token)).resolves.not.toThrow();
    });

    it('should not audit when token was not found (affected = 0)', async () => {
      tokenRepository.update.mockResolvedValue({ affected: 0 });

      await service.unregisterToken(employeeId, token);

      expect(auditService.log).not.toHaveBeenCalled();
    });
  });

  describe('getActiveTokens', () => {
    const employeeId = 'employee-uuid';

    it('should return active tokens for employee', async () => {
      const mockTokens = [
        {
          id: 'token-1',
          token: 'expo-push-token-1',
          platform: 'ios',
          isActive: true,
        },
        {
          id: 'token-2',
          token: 'expo-push-token-2',
          platform: 'android',
          isActive: true,
        },
      ];
      tokenRepository.find.mockResolvedValue(mockTokens);

      const result = await service.getActiveTokens(employeeId);

      expect(tokenRepository.find).toHaveBeenCalledWith({
        where: {
          employeeId,
          isActive: true,
          deletedAt: expect.anything(),
        },
      });
      expect(result).toEqual(mockTokens);
    });

    it('should return empty array if no active tokens', async () => {
      tokenRepository.find.mockResolvedValue([]);

      const result = await service.getActiveTokens(employeeId);

      expect(result).toEqual([]);
    });
  });

  describe('sendPushNotification', () => {
    const employeeId = 'employee-uuid';
    const title = 'New Message';
    const body = 'You have a new message from your provider';
    const data = { caseId: 'case-uuid', type: 'chat' };

    it('should successfully send push notification to all active tokens', async () => {
      const mockTokens = [
        {
          id: 'token-1',
          token: 'expo-push-token-1',
          platform: 'ios',
        },
        {
          id: 'token-2',
          token: 'expo-push-token-2',
          platform: 'android',
        },
      ];
      tokenRepository.find.mockResolvedValue(mockTokens);

      await service.sendPushNotification(employeeId, title, body, data);

      expect(tokenRepository.find).toHaveBeenCalledWith({
        where: {
          employeeId,
          isActive: true,
          deletedAt: expect.anything(),
        },
      });
      expect(notificationQueue.add).toHaveBeenCalledTimes(2);
      expect(notificationQueue.add).toHaveBeenCalledWith('send-push', {
        platform: 'ios',
        token: 'expo-push-token-1',
        title,
        body,
        data,
      });
      expect(notificationQueue.add).toHaveBeenCalledWith('send-push', {
        platform: 'android',
        token: 'expo-push-token-2',
        title,
        body,
        data,
      });
    });

    it('should send notification without data parameter', async () => {
      const mockTokens = [
        {
          id: 'token-1',
          token: 'expo-push-token-1',
          platform: 'ios',
        },
      ];
      tokenRepository.find.mockResolvedValue(mockTokens);

      await service.sendPushNotification(employeeId, title, body);

      expect(notificationQueue.add).toHaveBeenCalledWith('send-push', {
        platform: 'ios',
        token: 'expo-push-token-1',
        title,
        body,
        data: undefined,
      });
    });

    it('should not send notification if no active tokens', async () => {
      tokenRepository.find.mockResolvedValue([]);

      await service.sendPushNotification(employeeId, title, body, data);

      expect(tokenRepository.find).toHaveBeenCalled();
      expect(notificationQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('sendAppointmentReminder', () => {
    const hoursBeforeLabel = '24h';

    it('should send reminders for sessions 24 hours before', async () => {
      const mockProvider = { id: 'provider-1', firstName: 'Dr. John', lastName: 'Smith' };
      const mockSessions = [
        createSession({
          id: 'session-1',
          case: { id: 'case-1', employeeId: 'employee-1' },
          provider: mockProvider,
          scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        }),
        createSession({
          id: 'session-2',
          case: { id: 'case-2', employeeId: 'employee-2' },
          provider: mockProvider,
          scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        }),
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSessions),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const mockTokens = [{ id: 'token-1', token: 'expo-push-token-1', platform: 'ios' }];
      tokenRepository.find.mockResolvedValue(mockTokens);

      const result = await service.sendAppointmentReminder(hoursBeforeLabel);

      expect(sessionRepository.createQueryBuilder).toHaveBeenCalledWith('session');
      expect(queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith('session.case', 'c');
      expect(queryBuilder.innerJoinAndSelect).toHaveBeenCalledWith('session.provider', 'provider');
      expect(queryBuilder.where).toHaveBeenCalledWith('session.status = :status', {
        status: 'scheduled',
      });
      expect(queryBuilder.andWhere).toHaveBeenCalled();
      expect(notificationQueue.add).toHaveBeenCalledTimes(2);
      expect(result).toEqual({ sessionsNotified: 2 });
    });

    it('should send reminders for sessions 1 hour before', async () => {
      const oneHourBefore = '1h';
      const mockProvider = { id: 'provider-1', firstName: 'Dr. John', lastName: 'Smith' };
      const mockSessions = [
        createSession({
          id: 'session-1',
          case: { id: 'case-1', employeeId: 'employee-1' },
          provider: mockProvider,
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        }),
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSessions),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const mockTokens = [{ id: 'token-1', token: 'expo-push-token-1', platform: 'ios' }];
      tokenRepository.find.mockResolvedValue(mockTokens);

      await service.sendAppointmentReminder(oneHourBefore);

      expect(queryBuilder.where).toHaveBeenCalledWith('session.status = :status', {
        status: 'scheduled',
      });
      expect(notificationQueue.add).toHaveBeenCalled();
    });

    it('should not send reminders if no sessions found', async () => {
      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      const result = await service.sendAppointmentReminder(hoursBeforeLabel);

      expect(tokenRepository.find).not.toHaveBeenCalled();
      expect(notificationQueue.add).not.toHaveBeenCalled();
      expect(result).toEqual({ sessionsNotified: 0 });
    });

    it('should not send reminders if employee has no active tokens', async () => {
      const mockProvider = { id: 'provider-1', firstName: 'Dr. John', lastName: 'Smith' };
      const mockSessions = [
        createSession({
          id: 'session-1',
          case: { id: 'case-1', employeeId: 'employee-1' },
          provider: mockProvider,
          scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        }),
      ];

      const queryBuilder = {
        innerJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(mockSessions),
      };
      sessionRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);
      tokenRepository.find.mockResolvedValue([]);

      await service.sendAppointmentReminder(hoursBeforeLabel);

      expect(tokenRepository.find).toHaveBeenCalledWith({
        where: {
          employeeId: 'employee-1',
          isActive: true,
          deletedAt: expect.anything(),
        },
      });
      expect(notificationQueue.add).not.toHaveBeenCalled();
    });
  });
});
