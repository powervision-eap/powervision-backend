import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In } from 'typeorm';
import { SettingsService } from './settings.service';
import { SystemSetting } from '@/database/entities';
import { createMockRepository } from '../../../test/utils/test-helpers';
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

  beforeEach(async () => {
    repo = createMockRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [SettingsService, { provide: getRepositoryToken(SystemSetting), useValue: repo }],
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

    it('updates existing rows via repo.update', async () => {
      const existingAdmin = makeSetting('session.timeout.admin_minutes', '15');
      const existingDefault = makeSetting('session.timeout.default_minutes', '30');
      // findOne is called twice (once per key)
      repo.findOne.mockResolvedValueOnce(existingAdmin).mockResolvedValueOnce(existingDefault);
      repo.update.mockResolvedValue(undefined);

      const result = await service.updateSessionTimeoutConfig(dto, actorId);

      expect(result).toEqual({ adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 });
      expect(repo.update).toHaveBeenCalledTimes(2);
      expect(repo.update).toHaveBeenCalledWith(existingAdmin.id, {
        value: '20',
        updatedBy: actorId,
      });
      expect(repo.update).toHaveBeenCalledWith(existingDefault.id, {
        value: '45',
        updatedBy: actorId,
      });
    });

    it('creates rows via repo.save when they do not exist', async () => {
      repo.findOne.mockResolvedValue(null);
      repo.create.mockImplementation((data: Partial<SystemSetting>) => data as SystemSetting);
      repo.save.mockResolvedValue({});

      const result = await service.updateSessionTimeoutConfig(dto, actorId);

      expect(result).toEqual({ adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 });
      expect(repo.save).toHaveBeenCalledTimes(2);
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'session.timeout.admin_minutes', value: '20' }),
      );
      expect(repo.create).toHaveBeenCalledWith(
        expect.objectContaining({ key: 'session.timeout.default_minutes', value: '45' }),
      );
    });

    it('mixes update and create when only one row exists', async () => {
      const existing = makeSetting('session.timeout.admin_minutes', '15');
      repo.findOne
        .mockResolvedValueOnce(existing) // admin exists → update
        .mockResolvedValueOnce(null); // default missing → create
      repo.update.mockResolvedValue(undefined);
      repo.create.mockImplementation((data: Partial<SystemSetting>) => data as SystemSetting);
      repo.save.mockResolvedValue({});

      await service.updateSessionTimeoutConfig(dto, actorId);

      expect(repo.update).toHaveBeenCalledTimes(1);
      expect(repo.save).toHaveBeenCalledTimes(1);
    });
  });
});
