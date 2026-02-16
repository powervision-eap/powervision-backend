import { Test, TestingModule } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { RegisterTokenDto } from './dto';

describe('NotificationsController', () => {
  let controller: NotificationsController;
  let service: jest.Mocked<NotificationsService>;

  const mockToken = {
    id: 'token-uuid',
    employeeId: 'employee-uuid',
    employee: null,
    token: 'expo-push-token-xyz',
    platform: 'ios',
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  } as any;

  beforeEach(async () => {
    const mockService = {
      registerToken: jest.fn(),
      unregisterToken: jest.fn(),
      getActiveTokens: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: NotificationsService, useValue: mockService }],
    }).compile();

    controller = module.get<NotificationsController>(NotificationsController);
    service = module.get(NotificationsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('registerToken', () => {
    it('should register a push notification token', async () => {
      const dto: RegisterTokenDto = {
        token: 'expo-push-token-xyz',
        platform: 'ios',
      };

      service.registerToken.mockResolvedValue(mockToken);

      const result = await controller.registerToken('employee-uuid', dto);

      expect(result).toEqual(mockToken);
      expect(service.registerToken).toHaveBeenCalledWith('employee-uuid', dto);
    });
  });

  describe('unregisterToken', () => {
    it('should unregister a push notification token', async () => {
      service.unregisterToken.mockResolvedValue({ unregistered: true });

      const result = await controller.unregisterToken('employee-uuid', 'expo-push-token-xyz');

      expect(result).toEqual({ unregistered: true });
      expect(service.unregisterToken).toHaveBeenCalledWith('employee-uuid', 'expo-push-token-xyz');
    });
  });

  describe('getTokens', () => {
    it('should get active push tokens for an employee', async () => {
      const tokens = [mockToken];
      service.getActiveTokens.mockResolvedValue(tokens);

      const result = await controller.getTokens('employee-uuid');

      expect(result).toEqual(tokens);
      expect(service.getActiveTokens).toHaveBeenCalledWith('employee-uuid');
    });
  });
});
