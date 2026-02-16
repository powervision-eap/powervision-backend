import { Test, TestingModule } from '@nestjs/testing';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import {
  UpdateProfileDto,
  UpdateAvatarDto,
  MobileChangePasswordDto,
  UpdateNotificationPreferencesDto,
} from './dto';

describe('ProfileController', () => {
  let controller: ProfileController;
  let service: jest.Mocked<ProfileService>;

  const mockProfile = {
    id: 'employee-uuid',
    userId: 'user-uuid',
    accountId: 'account-uuid',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    phone: '555-0100',
    avatarUrl: 'https://example.com/avatar.jpg',
    dateOfBirth: new Date('1990-01-01'),
    gender: 'male',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as any;

  const mockEapCoverage = {
    accountName: 'Acme Corp',
    sessionsRemaining: 5,
    totalSessions: 6,
    dependentSessions: 3,
    coverageDetails: 'Full EAP coverage',
  } as any;

  const mockDependent = {
    id: 'dependent-uuid',
    employeeId: 'employee-uuid',
    firstName: 'Jane',
    lastName: 'Doe',
    relationship: 'spouse',
    dateOfBirth: new Date('1992-05-15'),
    createdAt: new Date(),
  } as any;

  const mockDependentCode = {
    dependentId: 'dependent-uuid',
    code: 'ABC123',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
  } as any;

  beforeEach(async () => {
    const mockService = {
      getProfile: jest.fn(),
      updateProfile: jest.fn(),
      updateAvatar: jest.fn(),
      removeAvatar: jest.fn(),
      getEapCoverage: jest.fn(),
      getDependents: jest.fn(),
      generateDependentCode: jest.fn(),
      deleteDependent: jest.fn(),
      changePassword: jest.fn(),
      updateNotificationPreferences: jest.fn(),
      getUsageSummary: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProfileController],
      providers: [{ provide: ProfileService, useValue: mockService }],
    }).compile();

    controller = module.get<ProfileController>(ProfileController);
    service = module.get(ProfileService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getProfile', () => {
    it('should return employee profile', async () => {
      service.getProfile.mockResolvedValue(mockProfile);

      const result = await controller.getProfile('employee-uuid');

      expect(result).toEqual(mockProfile);
      expect(service.getProfile).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('updateProfile', () => {
    it('should update employee profile', async () => {
      const dto: UpdateProfileDto = {
        phone: '555-9999',
      };

      const updatedProfile = { ...mockProfile, ...dto };
      service.updateProfile.mockResolvedValue(updatedProfile);

      const result = await controller.updateProfile('employee-uuid', dto);

      expect(result).toEqual(updatedProfile);
      expect(service.updateProfile).toHaveBeenCalledWith('employee-uuid', dto);
    });
  });

  describe('updateAvatar', () => {
    it('should update employee avatar', async () => {
      const dto: UpdateAvatarDto = {
        avatarUrl: 'https://example.com/new-avatar.jpg',
      };

      const updatedProfile = { ...mockProfile, avatarUrl: dto.avatarUrl };
      service.updateAvatar.mockResolvedValue(updatedProfile);

      const result = await controller.updateAvatar('employee-uuid', dto);

      expect(result).toEqual(updatedProfile);
      expect(service.updateAvatar).toHaveBeenCalledWith('employee-uuid', dto.avatarUrl);
    });

    it('should handle empty avatar URL', async () => {
      const dto: UpdateAvatarDto = {
        avatarUrl: undefined,
      };

      const updatedProfile = { ...mockProfile, avatarUrl: '' };
      service.updateAvatar.mockResolvedValue(updatedProfile);

      const result = await controller.updateAvatar('employee-uuid', dto);

      expect(result).toEqual(updatedProfile);
      expect(service.updateAvatar).toHaveBeenCalledWith('employee-uuid', '');
    });
  });

  describe('getEapCoverage', () => {
    it('should return EAP coverage details', async () => {
      service.getEapCoverage.mockResolvedValue(mockEapCoverage);

      const result = await controller.getEapCoverage('employee-uuid');

      expect(result).toEqual(mockEapCoverage);
      expect(service.getEapCoverage).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('getDependents', () => {
    it('should return employee dependents', async () => {
      const dependents = [mockDependent];
      service.getDependents.mockResolvedValue(dependents);

      const result = await controller.getDependents('employee-uuid');

      expect(result).toEqual(dependents);
      expect(service.getDependents).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('generateDependentCode', () => {
    it('should generate a time-limited registration code for a dependent', async () => {
      service.generateDependentCode.mockResolvedValue(mockDependentCode);

      const result = await controller.generateDependentCode('employee-uuid', 'dependent-uuid');

      expect(result).toEqual(mockDependentCode);
      expect(service.generateDependentCode).toHaveBeenCalledWith('employee-uuid', 'dependent-uuid');
    });
  });

  describe('removeAvatar', () => {
    it('should remove employee avatar', async () => {
      service.removeAvatar.mockResolvedValue({ message: 'Avatar removed' });

      const result = await controller.removeAvatar('employee-uuid');

      expect(result).toEqual({ message: 'Avatar removed' });
      expect(service.removeAvatar).toHaveBeenCalledWith('employee-uuid');
    });
  });

  describe('deleteDependent', () => {
    it('should soft delete a dependent', async () => {
      service.deleteDependent.mockResolvedValue({ message: 'Dependent removed' });

      const result = await controller.deleteDependent('employee-uuid', 'dependent-uuid');

      expect(result).toEqual({ message: 'Dependent removed' });
      expect(service.deleteDependent).toHaveBeenCalledWith('employee-uuid', 'dependent-uuid');
    });
  });

  describe('changePassword', () => {
    it('should change employee password', async () => {
      const dto: MobileChangePasswordDto = {
        currentPassword: 'OldPass1!',
        newPassword: 'NewPass2@',
      };
      service.changePassword.mockResolvedValue({ message: 'Password changed successfully' });

      const result = await controller.changePassword('employee-uuid', dto);

      expect(result).toEqual({ message: 'Password changed successfully' });
      expect(service.changePassword).toHaveBeenCalledWith(
        'employee-uuid',
        'OldPass1!',
        'NewPass2@',
      );
    });
  });

  describe('updateNotificationPreferences', () => {
    it('should update notification preferences', async () => {
      const dto: UpdateNotificationPreferencesDto = { chatMessages: true, bookingReminders: false };
      const response = { notificationPreferences: { chatMessages: true, bookingReminders: false } };
      service.updateNotificationPreferences.mockResolvedValue(response);

      const result = await controller.updateNotificationPreferences('employee-uuid', dto);

      expect(result).toEqual(response);
      expect(service.updateNotificationPreferences).toHaveBeenCalledWith('employee-uuid', dto);
    });
  });

  describe('getUsageSummary', () => {
    it('should return usage summary', async () => {
      const summary = {
        sessionsCompleted: 3,
        sessionsScheduled: 1,
        sessionsCancelled: 0,
        totalUsed: 4,
        sessionLimit: 10,
        sessionsRemaining: 6,
        hasActiveCoverage: true,
        contractEndDate: new Date('2026-12-31'),
      };
      service.getUsageSummary.mockResolvedValue(summary);

      const result = await controller.getUsageSummary('employee-uuid');

      expect(result).toEqual(summary);
      expect(service.getUsageSummary).toHaveBeenCalledWith('employee-uuid');
    });
  });
});
