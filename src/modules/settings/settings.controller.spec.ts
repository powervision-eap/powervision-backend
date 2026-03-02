import { Test, TestingModule } from '@nestjs/testing';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { UpdateSessionTimeoutDto } from './dto/session-timeout.dto';
import { SessionTimeoutConfig } from './settings.service';

describe('SettingsController', () => {
  let controller: SettingsController;
  let service: {
    getSessionTimeoutConfig: jest.Mock;
    updateSessionTimeoutConfig: jest.Mock;
  };

  const defaultConfig: SessionTimeoutConfig = {
    adminTimeoutMinutes: 15,
    defaultTimeoutMinutes: 30,
  };

  beforeEach(async () => {
    service = {
      getSessionTimeoutConfig: jest.fn(),
      updateSessionTimeoutConfig: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [{ provide: SettingsService, useValue: service }],
    }).compile();

    controller = module.get<SettingsController>(SettingsController);
  });

  afterEach(() => jest.clearAllMocks());

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  // ── GET session-timeout ───────────────────────────────────────────────────

  describe('getSessionTimeout', () => {
    it('delegates to service.getSessionTimeoutConfig and returns result', async () => {
      service.getSessionTimeoutConfig.mockResolvedValue(defaultConfig);

      const result = await controller.getSessionTimeout();

      expect(service.getSessionTimeoutConfig).toHaveBeenCalledTimes(1);
      expect(result).toEqual(defaultConfig);
    });

    it('propagates service rejection', async () => {
      service.getSessionTimeoutConfig.mockRejectedValue(new Error('DB error'));

      await expect(controller.getSessionTimeout()).rejects.toThrow('DB error');
    });
  });

  // ── PATCH session-timeout ─────────────────────────────────────────────────

  describe('updateSessionTimeout', () => {
    it('delegates to service.updateSessionTimeoutConfig with dto and actorId', async () => {
      const dto: UpdateSessionTimeoutDto = { adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 };
      const actorId = 'actor-uuid';
      const updated: SessionTimeoutConfig = { adminTimeoutMinutes: 20, defaultTimeoutMinutes: 45 };

      service.updateSessionTimeoutConfig.mockResolvedValue(updated);

      const result = await controller.updateSessionTimeout(dto, actorId);

      expect(service.updateSessionTimeoutConfig).toHaveBeenCalledWith(dto, actorId);
      expect(result).toEqual(updated);
    });

    it('propagates service rejection', async () => {
      const dto: UpdateSessionTimeoutDto = { adminTimeoutMinutes: 10, defaultTimeoutMinutes: 20 };
      service.updateSessionTimeoutConfig.mockRejectedValue(new Error('Forbidden'));

      await expect(controller.updateSessionTimeout(dto, 'actor')).rejects.toThrow('Forbidden');
    });
  });
});
