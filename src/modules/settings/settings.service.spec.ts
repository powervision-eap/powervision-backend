import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { SettingsService } from './settings.service';
import { SystemSetting } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { UpdateSessionTimeoutDto } from './dto/session-timeout.dto';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeSetting(key: string, value: string): SystemSetting {
  return {
    id: `id-${key}`,
    key,
    value,
    description: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as unknown as SystemSetting;
}

// ── Suite ─────────────────────────────────────────────────────────────────────

describe('SettingsService', () => {
  let service: SettingsService;
  let repo: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  beforeEach(async () => {
    repo = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: getRepositoryToken(SystemSetting), useValue: repo },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
  });

  afterEach(() => jest.clearAllMocks());

  // ── getSessionTimeoutConfig ───────────────────────────────────────────────

  describe('getSessionTimeoutConfig', () => {
    it('returns configured values when both rows exist', async () => {
      repo.find.mockResolvedValue([
        makeSetting('session.timeout.admin_minutes', '20'),
        makeSetting('session.timeout.default_minutes', '45'),
      ]);

      const result = await service.getSessionTimeoutConfig();

      expect(result).toEqual({ adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 });
      expect(repo.find).toHaveBeenCalledWith({
        where: { key: In(['session.timeout.admin_minutes', 'session.timeout.default_minutes']) },
      });
    });

    it('returns default 15/30 when no rows exist', async () => {
      repo.find.mockResolvedValue([]);

      const result = await service.getSessionTimeoutConfig();

      expect(result).toEqual({ adminTimeoutMinutes: 15, defaultTimeoutMinutes: 30 });
    });

    it('returns default for missing admin row only', async () => {
      repo.find.mockResolvedValue([makeSetting('session.timeout.default_minutes', '40')]);

      const result = await service.getSessionTimeoutConfig();

      expect(result).toEqual({ adminTimeoutMinutes: 15, defaultTimeoutMinutes: 40 });
    });

    it('returns default for missing default row only', async () => {
      repo.find.mockResolvedValue([makeSetting('session.timeout.admin_minutes', '10')]);

      const result = await service.getSessionTimeoutConfig();

      expect(result).toEqual({ adminTimeoutMinutes: 10, defaultTimeoutMinutes: 30 });
    });
  });

  // ── updateSessionTimeoutConfig ────────────────────────────────────────────

  describe('updateSessionTimeoutConfig', () => {
    const dto: UpdateSessionTimeoutDto = { adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 };
    const actorId = 'actor-uuid';

    it('upserts existing rows atomically and emits UPDATE audit', async () => {
      const existingAdmin = makeSetting('session.timeout.admin_minutes', '15');
      const existingDefault = makeSetting('session.timeout.default_minutes', '30');
      // findOne is called twice (once per key) — only for audit metadata
      repo.findOne.mockResolvedValueOnce(existingAdmin).mockResolvedValueOnce(existingDefault);
      repo.upsert.mockResolvedValue({ identifiers: [], generatedMaps: [], raw: [] } as any);

      const result = await service.updateSessionTimeoutConfig(dto, actorId);

      expect(result).toEqual({ adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 });
      // Atomic write path — update/save must NOT be called
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
      // upsert called once per key
      expect(repo.upsert).toHaveBeenCalledTimes(2);
      expect(repo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'session.timeout.admin_minutes',
          value: '20',
          updatedBy: actorId,
        }),
        ['key'],
      );
      expect(repo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'session.timeout.default_minutes',
          value: '45',
          updatedBy: actorId,
        }),
        ['key'],
      );
      expect(auditService.log).toHaveBeenCalledTimes(2);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          entityType: 'system_setting',
          entityId: existingAdmin.id,
          actorId,
          oldValue: { key: 'session.timeout.admin_minutes', value: '15' },
        }),
      );
    });

    it('upserts new rows atomically and emits CREATE audit', async () => {
      // No rows exist yet — upsert will INSERT and return a new identifier
      repo.findOne.mockResolvedValue(null);
      repo.upsert
        .mockResolvedValueOnce({
          identifiers: [{ id: 'new-admin-uuid' }],
          generatedMaps: [],
          raw: [],
        } as any)
        .mockResolvedValueOnce({
          identifiers: [{ id: 'new-default-uuid' }],
          generatedMaps: [],
          raw: [],
        } as any);

      const result = await service.updateSessionTimeoutConfig(dto, actorId);

      expect(result).toEqual({ adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 });
      expect(repo.update).not.toHaveBeenCalled();
      expect(repo.save).not.toHaveBeenCalled();
      expect(repo.upsert).toHaveBeenCalledTimes(2);
      // createdBy must be set for INSERT path
      expect(repo.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          key: 'session.timeout.admin_minutes',
          value: '20',
          createdBy: actorId,
        }),
        ['key'],
      );
      expect(auditService.log).toHaveBeenCalledTimes(2);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'system_setting',
          entityId: 'new-admin-uuid',
          actorId,
        }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          entityType: 'system_setting',
          entityId: 'new-default-uuid',
          actorId,
        }),
      );
    });

    it('mixes UPDATE and CREATE audit when only one row exists', async () => {
      const existing = makeSetting('session.timeout.admin_minutes', '15');
      repo.findOne
        .mockResolvedValueOnce(existing) // admin exists → UPDATE audit
        .mockResolvedValueOnce(null); // default missing → CREATE audit
      repo.upsert
        .mockResolvedValueOnce({
          identifiers: [{ id: existing.id }],
          generatedMaps: [],
          raw: [],
        } as any)
        .mockResolvedValueOnce({
          identifiers: [{ id: 'new-default-uuid' }],
          generatedMaps: [],
          raw: [],
        } as any);

      await service.updateSessionTimeoutConfig(dto, actorId);

      expect(repo.upsert).toHaveBeenCalledTimes(2);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'UPDATE', entityId: existing.id }),
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityId: 'new-default-uuid' }),
      );
    });
  });
});
