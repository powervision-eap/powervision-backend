import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Repository } from 'typeorm';
import { Queue, Job } from 'bullmq';
import { Cache } from 'cache-manager';
import { ScheduledProcessor } from './scheduled.processor';
import {
  UserSession,
  Otp,
  PasswordResetToken,
  AuditLog,
  User,
  Session,
  PushNotificationToken,
  Contract,
  AccountPoc,
  Provider,
} from '@/database/entities';
import { IsNull } from 'typeorm';

describe('ScheduledProcessor', () => {
  let processor: ScheduledProcessor;
  let sessionRepo: jest.Mocked<Repository<UserSession>>;
  let otpRepo: jest.Mocked<Repository<Otp>>;
  let resetTokenRepo: jest.Mocked<Repository<PasswordResetToken>>;
  let auditLogRepo: jest.Mocked<Repository<AuditLog>>;
  let userRepo: jest.Mocked<Repository<User>>;
  let appointmentRepo: jest.Mocked<Repository<Session>>;
  let pushTokenRepo: jest.Mocked<Repository<PushNotificationToken>>;
  let contractRepo: jest.Mocked<Repository<Contract>>;
  let pocRepo: jest.Mocked<Repository<AccountPoc>>;
  let providerRepo: jest.Mocked<Repository<Provider>>;
  let emailQueue: jest.Mocked<Queue>;
  let notificationQueue: jest.Mocked<Queue>;
  let cacheManager: jest.Mocked<Cache>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduledProcessor,
        {
          provide: getRepositoryToken(UserSession),
          useValue: {
            find: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Otp),
          useValue: { delete: jest.fn() },
        },
        {
          provide: getRepositoryToken(PasswordResetToken),
          useValue: { delete: jest.fn() },
        },
        {
          provide: getRepositoryToken(AuditLog),
          useValue: {
            save: jest.fn(),
            create: jest.fn((data) => data),
            delete: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            createQueryBuilder: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Session),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(PushNotificationToken),
          useValue: { find: jest.fn() },
        },
        {
          provide: getRepositoryToken(Contract),
          useValue: {
            createQueryBuilder: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(AccountPoc),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: getRepositoryToken(Provider),
          useValue: { find: jest.fn() },
        },
        {
          provide: getQueueToken('email'),
          useValue: { add: jest.fn() },
        },
        {
          provide: getQueueToken('notification'),
          useValue: { add: jest.fn() },
        },
        {
          provide: CACHE_MANAGER,
          useValue: { get: jest.fn(), set: jest.fn() },
        },
      ],
    }).compile();

    processor = module.get<ScheduledProcessor>(ScheduledProcessor);
    sessionRepo = module.get(getRepositoryToken(UserSession));
    otpRepo = module.get(getRepositoryToken(Otp));
    resetTokenRepo = module.get(getRepositoryToken(PasswordResetToken));
    auditLogRepo = module.get(getRepositoryToken(AuditLog));
    userRepo = module.get(getRepositoryToken(User));
    appointmentRepo = module.get(getRepositoryToken(Session));
    pushTokenRepo = module.get(getRepositoryToken(PushNotificationToken));
    contractRepo = module.get(getRepositoryToken(Contract));
    pocRepo = module.get(getRepositoryToken(AccountPoc));
    providerRepo = module.get(getRepositoryToken(Provider));
    emailQueue = module.get(getQueueToken('email'));
    notificationQueue = module.get(getQueueToken('notification'));
    cacheManager = module.get(CACHE_MANAGER);

    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('process - session-timeout-check', () => {
    it('should revoke idle sessions older than 30 minutes', async () => {
      const thirtyMinAgo = new Date(Date.now() - 31 * 60 * 1000);
      const sessions = [
        {
          id: 'session-1',
          userId: 'user-1',
          isRevoked: false,
          lastActivityAt: thirtyMinAgo,
        },
      ] as UserSession[];

      const mockJob = {
        id: 'job-1',
        data: { type: 'session-timeout-check' },
      } as Job;

      sessionRepo.find.mockResolvedValue(sessions);
      cacheManager.get.mockResolvedValue(null);
      sessionRepo.update.mockResolvedValue(undefined as any);
      auditLogRepo.save.mockResolvedValue({} as AuditLog);

      await processor.process(mockJob);

      expect(sessionRepo.update).toHaveBeenCalledWith('session-1', { isRevoked: true });
      expect(auditLogRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'LOGOUT',
          entityType: 'user_session',
          entityId: 'session-1',
          actorId: '00000000-0000-0000-0000-000000000001',
        }),
      );
    });

    it('should use cache last activity if available', async () => {
      const recentActivity = new Date(Date.now() - 10 * 60 * 1000);
      const sessions = [
        {
          id: 'session-2',
          userId: 'user-2',
          isRevoked: false,
          lastActivityAt: new Date(Date.now() - 40 * 60 * 1000),
        },
      ] as UserSession[];

      const mockJob = {
        id: 'job-2',
        data: { type: 'session-timeout-check' },
      } as Job;

      sessionRepo.find.mockResolvedValue(sessions);
      cacheManager.get.mockResolvedValue(recentActivity.toISOString());

      await processor.process(mockJob);

      expect(sessionRepo.update).not.toHaveBeenCalled();
      expect(auditLogRepo.save).not.toHaveBeenCalled();
    });

    it('should handle invalid date in cache gracefully', async () => {
      const sessions = [
        {
          id: 'session-3',
          userId: 'user-3',
          isRevoked: false,
          lastActivityAt: new Date(Date.now() - 40 * 60 * 1000),
        },
      ] as UserSession[];

      const mockJob = {
        id: 'job-3',
        data: { type: 'session-timeout-check' },
      } as Job;

      sessionRepo.find.mockResolvedValue(sessions);
      cacheManager.get.mockResolvedValue('invalid-date-string');
      sessionRepo.update.mockResolvedValue(undefined as any);
      auditLogRepo.save.mockResolvedValue({} as AuditLog);

      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(mockJob);

      expect(loggerWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('Invalid date in cache for session session-3'),
      );
      expect(sessionRepo.update).toHaveBeenCalledWith('session-3', { isRevoked: true });
    });
  });

  describe('process - token-cleanup', () => {
    it('should delete expired tokens and old revoked sessions', async () => {
      const mockJob = {
        id: 'job-3',
        data: { type: 'token-cleanup' },
      } as Job;

      otpRepo.delete.mockResolvedValue({ affected: 5 } as any);
      resetTokenRepo.delete.mockResolvedValue({ affected: 3 } as any);
      sessionRepo.delete.mockResolvedValue({ affected: 10 } as any);

      await processor.process(mockJob);

      expect(otpRepo.delete).toHaveBeenCalled();
      expect(resetTokenRepo.delete).toHaveBeenCalled();
      expect(sessionRepo.delete).toHaveBeenCalled();
    });

    it('should handle null affected counts in token cleanup', async () => {
      const mockJob = {
        id: 'job-3b',
        data: { type: 'token-cleanup' },
      } as Job;

      otpRepo.delete.mockResolvedValue({ affected: undefined } as any);
      resetTokenRepo.delete.mockResolvedValue({ affected: null } as any);
      sessionRepo.delete.mockResolvedValue({ affected: undefined } as any);

      await processor.process(mockJob);

      expect(otpRepo.delete).toHaveBeenCalled();
      expect(resetTokenRepo.delete).toHaveBeenCalled();
      expect(sessionRepo.delete).toHaveBeenCalled();
    });
  });

  describe('process - audit-retention', () => {
    it('should delete audit logs older than 7 years', async () => {
      const mockJob = {
        id: 'job-4',
        data: { type: 'audit-retention' },
      } as Job;

      auditLogRepo.delete.mockResolvedValue({ affected: 1000 } as any);

      await processor.process(mockJob);

      expect(auditLogRepo.delete).toHaveBeenCalledWith(
        expect.objectContaining({
          createdAt: expect.any(Object),
        }),
      );
    });
  });

  describe('process - audit-retention with undefined affected', () => {
    it('should default to 0 when affected is undefined', async () => {
      const mockJob = {
        id: 'job-4b',
        data: { type: 'audit-retention' },
      } as Job;

      auditLogRepo.delete.mockResolvedValue({ affected: undefined } as any);

      await processor.process(mockJob);

      expect(auditLogRepo.delete).toHaveBeenCalled();
    });
  });

  describe('process - account-anonymization', () => {
    it('should anonymize deleted users older than 90 days', async () => {
      const mockQueryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          { id: 'user-1', email: 'deleted@example.com' },
          { id: 'user-2', email: 'removed@example.com' },
        ]),
      };

      const mockJob = {
        id: 'job-5',
        data: { type: 'account-anonymization' },
      } as Job;

      userRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);
      userRepo.update.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(userRepo.update).toHaveBeenCalledTimes(2);
      expect(userRepo.update).toHaveBeenCalledWith('user-1', {
        email: 'anonymized-user-1@deleted.local',
        firstName: 'Anonymized',
        lastName: 'User',
        passwordHash: 'ANONYMIZED',
        refreshToken: null,
        entraId: null,
      });
    });
  });

  describe('process - appointment-reminder-24h', () => {
    it('should send reminders for sessions starting in 24 hours', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const sessions = [
        {
          id: 'session-1',
          scheduledAt: tomorrow,
          status: 'scheduled',
          case: {
            employeeId: 'emp-1',
            employee: { id: 'emp-1', email: 'emp1@test.com', firstName: 'Jane' },
          },
          provider: { firstName: 'Dr.', lastName: 'Smith' },
        },
      ] as unknown as Session[];

      const pushTokens = [
        { platform: 'ios', token: 'token-123', isActive: true },
      ] as PushNotificationToken[];

      const mockJob = {
        id: 'job-6',
        data: { type: 'appointment-reminder-24h' },
      } as Job;

      appointmentRepo.find.mockResolvedValue(sessions);
      pushTokenRepo.find.mockResolvedValue(pushTokens);
      notificationQueue.add.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(appointmentRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'scheduled',
          }),
        }),
      );
      expect(notificationQueue.add).toHaveBeenCalledWith(
        'send-push',
        {
          platform: 'ios',
          token: 'token-123',
          title: 'Upcoming Session Reminder',
          body: expect.stringContaining('tomorrow'),
          data: { sessionId: 'session-1', type: 'reminder_24h' },
        },
        expect.objectContaining({ jobId: expect.any(String) }),
      );
      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-reminder',
        expect.objectContaining({
          to: 'emp1@test.com',
          subject: 'Session Reminder - Tomorrow',
          templateCode: 'APPOINTMENT_REMINDER',
          templateVariables: expect.objectContaining({ firstName: 'Jane', reminderType: '24h' }),
          htmlContent: expect.any(String),
        }),
        expect.objectContaining({ jobId: expect.any(String) }),
      );
    });

    it('should skip sessions without employee ID', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const sessions = [
        {
          id: 'session-2',
          scheduledAt: tomorrow,
          status: 'scheduled',
          case: null,
          provider: { firstName: 'Dr.', lastName: 'Smith' },
        },
      ] as unknown as Session[];

      const mockJob = {
        id: 'job-7',
        data: { type: 'appointment-reminder-24h' },
      } as Job;

      appointmentRepo.find.mockResolvedValue(sessions);

      await processor.process(mockJob);

      expect(pushTokenRepo.find).not.toHaveBeenCalled();
      expect(notificationQueue.add).not.toHaveBeenCalled();
      expect(emailQueue.add).not.toHaveBeenCalled();
    });

    it('should skip duplicate reminders when already sent', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const sessions = [
        {
          id: 'session-duplicate',
          scheduledAt: tomorrow,
          status: 'scheduled',
          case: {
            employeeId: 'emp-1',
            employee: { id: 'emp-1', email: 'emp1@test.com', firstName: 'Jane' },
          },
          provider: { firstName: 'Dr.', lastName: 'Smith' },
        },
      ] as unknown as Session[];

      const mockJob = {
        id: 'job-8',
        data: { type: 'appointment-reminder-24h' },
      } as Job;

      appointmentRepo.find.mockResolvedValue(sessions);
      cacheManager.get.mockResolvedValue('already-sent');

      const loggerDebugSpy = jest.spyOn(Logger.prototype, 'debug');

      await processor.process(mockJob);

      expect(loggerDebugSpy).toHaveBeenCalledWith(
        expect.stringContaining('Skipping duplicate reminder for session session-duplicate'),
      );
      expect(pushTokenRepo.find).not.toHaveBeenCalled();
      expect(notificationQueue.add).not.toHaveBeenCalled();
      expect(emailQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('process - appointment-reminder-1h', () => {
    it('should send reminders for sessions starting in 1 hour', async () => {
      const inOneHour = new Date(Date.now() + 60 * 60 * 1000);
      const sessions = [
        {
          id: 'session-3',
          scheduledAt: inOneHour,
          status: 'scheduled',
          case: {
            employeeId: 'emp-2',
            employee: { id: 'emp-2', email: 'emp2@test.com', firstName: 'Bob' },
          },
          provider: { firstName: 'Dr.', lastName: 'Jones' },
        },
      ] as unknown as Session[];

      const pushTokens = [
        { platform: 'android', token: 'token-456', isActive: true },
      ] as PushNotificationToken[];

      const mockJob = {
        id: 'job-8',
        data: { type: 'appointment-reminder-1h' },
      } as Job;

      appointmentRepo.find.mockResolvedValue(sessions);
      pushTokenRepo.find.mockResolvedValue(pushTokens);
      notificationQueue.add.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(notificationQueue.add).toHaveBeenCalledWith(
        'send-push',
        {
          platform: 'android',
          token: 'token-456',
          title: 'Upcoming Session Reminder',
          body: expect.stringContaining('1 hour'),
          data: { sessionId: 'session-3', type: 'reminder_1h' },
        },
        expect.objectContaining({ jobId: expect.any(String) }),
      );
      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-reminder',
        expect.objectContaining({
          to: 'emp2@test.com',
          subject: 'Session Reminder - Starting Soon',
          templateCode: 'APPOINTMENT_REMINDER',
          templateVariables: expect.objectContaining({ firstName: 'Bob', reminderType: '1h' }),
          htmlContent: expect.any(String),
        }),
        expect.objectContaining({ jobId: expect.any(String) }),
      );
    });
  });

  describe('process - appointment-reminder with null provider', () => {
    it('should use "your counselor" when provider is null', async () => {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const sessions = [
        {
          id: 'session-np',
          scheduledAt: tomorrow,
          status: 'scheduled',
          case: {
            employeeId: 'emp-np',
            employee: { id: 'emp-np', email: 'empnp@test.com', firstName: 'Alex' },
          },
          provider: null,
        },
      ] as unknown as Session[];

      const pushTokens = [
        { platform: 'ios', token: 'token-np', isActive: true },
      ] as PushNotificationToken[];

      const mockJob = {
        id: 'job-np',
        data: { type: 'appointment-reminder-24h' },
      } as Job;

      appointmentRepo.find.mockResolvedValue(sessions);
      pushTokenRepo.find.mockResolvedValue(pushTokens);
      notificationQueue.add.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(mockJob);

      expect(notificationQueue.add).toHaveBeenCalledWith(
        'send-push',
        {
          platform: 'ios',
          token: 'token-np',
          title: 'Upcoming Session Reminder',
          body: expect.stringContaining('your counselor'),
          data: { sessionId: 'session-np', type: 'reminder_24h' },
        },
        expect.objectContaining({ jobId: expect.any(String) }),
      );
    });
  });

  describe('process - contract-expiry-check', () => {
    it('should log and skip when no contracts are expiring', async () => {
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      };

      contractRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);

      const mockJob = { id: 'job-ce', data: { type: 'contract-expiry-check' } } as Job;
      const logSpy = jest.spyOn(Logger.prototype, 'log');

      await processor.process(mockJob);

      expect(contractRepo.createQueryBuilder).toHaveBeenCalledWith('contract');
      expect(emailQueue.add).not.toHaveBeenCalled();
      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Contract expiry check: found 0 expiring contracts'),
      );
    });

    it('should send 30-day alert to account manager when manager email is available', async () => {
      const now = new Date();
      const in20days = new Date(now.getTime() + 20 * 24 * 60 * 60 * 1000);
      const expiringContract = {
        id: 'contract-uuid',
        contractNumber: 'CNT-001',
        accountId: 'account-uuid',
        endDate: in20days,
        account: { name: 'Acme Corp', manager: { email: 'manager@acme.com' } },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([expiringContract]),
      };

      contractRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      // daysUntilExpiry ≈ 20 → isWithin30Days=true AND isWithin90Days=true.
      // Both branches now fire independently: 30-day manager alert + 90-day HR POC lookup.
      // No HR POC exists for this account, so only the manager email is queued.
      pocRepo.findOne.mockResolvedValue(null);
      emailQueue.add.mockResolvedValue(undefined as any);

      const mockJob = { id: 'job-ce-30', data: { type: 'contract-expiry-check' } } as Job;

      await processor.process(mockJob);

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-contract-expiry-alert',
        expect.objectContaining({
          to: 'manager@acme.com',
          alertWindow: 30,
          recipient: 'account_manager',
        }),
        expect.objectContaining({ jobId: 'contract-expiry-30d-contract-uuid' }),
      );
      // 90-day branch also fires independently (contract is within 90 days too);
      // pocRepo.findOne is called but returns null so no HR POC email is sent.
      expect(pocRepo.findOne).toHaveBeenCalled();
      // Only 1 email queued (manager); HR POC email skipped because no HR POC found.
      expect(emailQueue.add).toHaveBeenCalledTimes(1);
    });

    it('should send 90-day alert to HR POC using `to` field', async () => {
      const now = new Date();
      const in60days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
      const expiringContract = {
        id: 'contract-uuid-2',
        contractNumber: 'CNT-002',
        accountId: 'account-uuid-2',
        endDate: in60days,
        account: { name: 'Beta Inc', manager: null },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([expiringContract]),
      };

      contractRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      pocRepo.findOne.mockResolvedValue({
        email: 'hrpoc@beta.com',
        firstName: 'Jane',
        lastName: 'Smith',
      } as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      const mockJob = { id: 'job-ce-90', data: { type: 'contract-expiry-check' } } as Job;

      await processor.process(mockJob);

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-contract-expiry-alert',
        expect.objectContaining({
          to: 'hrpoc@beta.com',
          alertWindow: 90,
          recipient: 'hr_poc',
        }),
        expect.objectContaining({ jobId: 'contract-expiry-90d-contract-uuid-2' }),
      );
    });

    it('should skip 30-day alert and warn when account has no manager email', async () => {
      const now = new Date();
      const in15days = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000);
      const expiringContract = {
        id: 'contract-no-mgr',
        contractNumber: 'CNT-003',
        accountId: 'account-uuid-3',
        endDate: in15days,
        account: { name: 'Gamma Ltd', manager: null },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([expiringContract]),
      };

      contractRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);
      cacheManager.get.mockResolvedValue(null);
      pocRepo.findOne.mockResolvedValue(null);

      const warnSpy = jest.spyOn(Logger.prototype, 'warn');
      const mockJob = { id: 'job-ce-nomgr', data: { type: 'contract-expiry-check' } } as Job;

      await processor.process(mockJob);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('No account manager email found for account account-uuid-3'),
      );
    });
  });

  describe('process - contract-expiry-check no HR POC', () => {
    it('should log warning when no HR POC is found for a 90-day expiry contract', async () => {
      const now = new Date();
      const in60days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);
      const expiringContract = {
        id: 'contract-no-poc',
        contractNumber: 'CNT-090',
        accountId: 'account-no-poc',
        endDate: in60days,
        account: { name: 'NoPoc Corp', manager: null },
      };

      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([expiringContract]),
      };

      contractRepo.createQueryBuilder = jest.fn().mockReturnValue(mockQueryBuilder);
      cacheManager.get.mockResolvedValue(null);
      // No HR POC found
      pocRepo.findOne.mockResolvedValue(null);

      const warnSpy = jest.spyOn(Logger.prototype, 'warn');
      const mockJob = {
        id: 'job-ce-nopoc',
        data: { type: 'contract-expiry-check' },
      } as Job;

      await processor.process(mockJob);

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('No active HR POC found for account account-no-poc'),
      );
      expect(emailQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('process - license-expiry-check', () => {
    const makeJob = () => ({ id: 'job-lic', data: { type: 'license-expiry-check' } }) as Job;

    it('should log summary and send no alerts when no active providers exist', async () => {
      providerRepo.find.mockResolvedValue([]);
      const logSpy = jest.spyOn(Logger.prototype, 'log');

      await processor.process(makeJob());

      expect(emailQueue.add).not.toHaveBeenCalled();
      expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('scanned 0 providers'));
    });

    it('should send 30-day alert when license expires within 30 days', async () => {
      const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
      const provider = {
        id: 'prov-1',
        firstName: 'Alice',
        lastName: 'Walker',
        email: 'alice@test.com',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-001',
            licenseType: 'LCSW',
            licenseExpiration: in20Days.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(makeJob());

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-license-expiry-alert',
        expect.objectContaining({
          to: 'alice@test.com',
          templateCode: 'LICENSE_EXPIRY_ALERT',
          templateVariables: expect.objectContaining({
            providerName: 'Alice Walker',
            licenseNumber: 'LIC-001',
            licenseType: 'LCSW',
          }),
          subject: expect.any(String),
          htmlContent: expect.any(String),
        }),
        expect.objectContaining({ jobId: 'license-expiry-30d-prov-1:LIC-001:0' }),
      );
      expect(cacheManager.set).toHaveBeenCalledWith(
        'license-expiry:30d:prov-1:LIC-001:0',
        true,
        8 * 24 * 60 * 60 * 1000,
      );
    });

    it('should warn and skip when provider has no email (30-day)', async () => {
      const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
      const provider = {
        id: 'prov-no-email',
        firstName: 'No',
        lastName: 'Email',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-NE',
            licenseType: 'LCSW',
            licenseExpiration: in20Days.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(makeJob());

      expect(emailQueue.add).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('has no email'));
    });

    it('should send 90-day alert (else branch) when license expires in 31–90 days', async () => {
      const in60Days = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
      const provider = {
        id: 'prov-2',
        firstName: 'Bob',
        lastName: 'Martin',
        email: 'bob@test.com',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-002',
            licenseType: 'LPC',
            licenseExpiration: in60Days.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(makeJob());

      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-license-expiry-alert',
        expect.objectContaining({
          to: 'bob@test.com',
          templateCode: 'LICENSE_EXPIRY_ALERT',
          templateVariables: expect.objectContaining({
            providerName: 'Bob Martin',
            licenseNumber: 'LIC-002',
            licenseType: 'LPC',
          }),
          subject: expect.any(String),
          htmlContent: expect.any(String),
        }),
        expect.objectContaining({ jobId: 'license-expiry-90d-prov-2:LIC-002:0' }),
      );
    });

    it('should log warning and skip when license is already past expiry', async () => {
      const pastDate = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);
      const provider = {
        id: 'prov-3',
        firstName: 'Carol',
        lastName: 'Danvers',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-003',
            licenseType: 'LCSW',
            licenseExpiration: pastDate.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(makeJob());

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('prov-3'));
      expect(emailQueue.add).not.toHaveBeenCalled();
    });

    it('should skip license with invalid/malformed date and log warning', async () => {
      const provider = {
        id: 'prov-4',
        firstName: 'Dave',
        lastName: 'Grohl',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-004',
            licenseType: 'LPC',
            licenseExpiration: 'not-a-date',
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      const warnSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(makeJob());

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('invalid licenseExpiration value'),
      );
      expect(emailQueue.add).not.toHaveBeenCalled();
    });

    it('should skip alert when cache already has a hit (idempotency)', async () => {
      const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
      const provider = {
        id: 'prov-5',
        firstName: 'Eve',
        lastName: 'Online',
        providerStatus: 'active',
        licenses: [
          {
            licenseNumber: 'LIC-005',
            licenseType: 'LCSW',
            licenseExpiration: in20Days.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);
      // Cache already set — should skip
      cacheManager.get.mockResolvedValue(true);

      await processor.process(makeJob());

      expect(emailQueue.add).not.toHaveBeenCalled();
      expect(cacheManager.set).not.toHaveBeenCalled();
    });

    it('should skip licenses with no licenseExpiration field', async () => {
      const provider = {
        id: 'prov-6',
        firstName: 'Frank',
        lastName: 'Castle',
        providerStatus: 'active',
        licenses: [{ licenseNumber: 'LIC-006', licenseType: 'LPC', licenseExpiration: null }],
      } as any;

      providerRepo.find.mockResolvedValue([provider]);

      await processor.process(makeJob());

      expect(emailQueue.add).not.toHaveBeenCalled();
    });

    it('should include full_time providers in license expiry check', async () => {
      const in20Days = new Date(Date.now() + 20 * 24 * 60 * 60 * 1000);
      const fullTimeProvider = {
        id: 'prov-ft-1',
        firstName: 'Grace',
        lastName: 'Hopper',
        email: 'grace@test.com',
        providerStatus: 'full_time',
        licenses: [
          {
            licenseNumber: 'LIC-FT-001',
            licenseType: 'rpy',
            licenseExpiration: in20Days.toISOString(),
          },
        ],
      } as any;

      providerRepo.find.mockResolvedValue([fullTimeProvider]);
      cacheManager.get.mockResolvedValue(null);
      cacheManager.set.mockResolvedValue(undefined as any);
      emailQueue.add.mockResolvedValue(undefined as any);

      await processor.process(makeJob());

      // Verify the find query filters by full_time only
      expect(providerRepo.find).toHaveBeenCalledWith({
        where: { providerStatus: 'full_time', deletedAt: IsNull() },
      });
      expect(emailQueue.add).toHaveBeenCalledWith(
        'send-license-expiry-alert',
        expect.objectContaining({ to: 'grace@test.com' }),
        expect.any(Object),
      );
    });
  });

  describe('process - unknown job type', () => {
    it('should log warning for unknown scheduled job type', async () => {
      const mockJob = {
        id: 'job-9',
        data: { type: 'unknown-type' },
      } as Job;

      const logSpy = jest.spyOn(Logger.prototype, 'warn');

      await processor.process(mockJob);

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Unknown scheduled job type: unknown-type'),
      );
    });
  });

  describe('process - error handling', () => {
    it('should throw and log error when handler fails', async () => {
      const mockJob = {
        id: 'job-error',
        data: { type: 'token-cleanup' },
      } as Job;

      const error = new Error('Database failure');
      otpRepo.delete.mockRejectedValue(error);

      const errorSpy = jest.spyOn(Logger.prototype, 'error');

      await expect(processor.process(mockJob)).rejects.toThrow('Database failure');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scheduled job token-cleanup failed'),
      );
    });

    it('should throw and log error when session-timeout-check fails', async () => {
      const mockJob = {
        id: 'job-session-error',
        data: { type: 'session-timeout-check' },
      } as Job;

      const error = new Error('Session query failed');
      sessionRepo.find.mockRejectedValue(error);

      const errorSpy = jest.spyOn(Logger.prototype, 'error');

      await expect(processor.process(mockJob)).rejects.toThrow('Session query failed');

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Scheduled job session-timeout-check failed'),
      );
    });
  });
});
