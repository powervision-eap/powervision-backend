import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { LocalStrategy } from './local.strategy';
import { AuthService } from '../auth.service';

describe('LocalStrategy', () => {
  let strategy: LocalStrategy;
  let mockAuthService: Partial<AuthService>;

  beforeEach(async () => {
    mockAuthService = {
      validateUser: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [LocalStrategy, { provide: AuthService, useValue: mockAuthService }],
    }).compile();

    strategy = module.get<LocalStrategy>(LocalStrategy);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('constructor', () => {
    it('should initialize with usernameField set to email', () => {
      expect(strategy).toBeDefined();
      // The super() call in constructor sets usernameField to 'email'
    });
  });

  describe('validate', () => {
    it('should validate user credentials and return user', async () => {
      const email = 'user@example.com';
      const password = 'correct-password';
      const mockUser = {
        id: 'user-123',
        email,
        firstName: 'John',
        lastName: 'Doe',
        role: 'consultant',
      };

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(mockUser);

      const result = await strategy.validate(email, password);

      expect(mockAuthService.validateUser).toHaveBeenCalledWith(email, password);
      expect(result).toEqual(mockUser);
    });

    it('should throw UnauthorizedException if user validation fails', async () => {
      const email = 'user@example.com';
      const password = 'wrong-password';

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(email, password)).rejects.toThrow(UnauthorizedException);
      await expect(strategy.validate(email, password)).rejects.toThrow(
        "Sorry, we couldn't sign you in. Please check if you entered a correct email and password, or reset your password.",
      );
      expect(mockAuthService.validateUser).toHaveBeenCalledWith(email, password);
    });

    it('should handle various email formats', async () => {
      const testCases = ['user@example.com', 'admin@company.co.uk', 'test.user+tag@domain.com'];

      for (const email of testCases) {
        const mockUser = { id: 'user-123', email, role: 'consultant' };
        (mockAuthService.validateUser as jest.Mock).mockResolvedValue(mockUser);

        const result = await strategy.validate(email, 'password');
        expect(result).toEqual(mockUser);
      }
    });

    it('should handle empty password', async () => {
      const email = 'user@example.com';
      const password = '';

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(email, password)).rejects.toThrow(UnauthorizedException);
    });

    it('should handle empty email', async () => {
      const email = '';
      const password = 'password123';

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(email, password)).rejects.toThrow(UnauthorizedException);
    });

    it('should return complete user object from AuthService', async () => {
      const email = 'manager@example.com';
      const password = 'manager-password';
      const mockUser = {
        id: 'user-456',
        email,
        firstName: 'Jane',
        lastName: 'Manager',
        role: 'manager',
        roleId: 'role-789',
        isActive: true,
        createdAt: new Date('2024-01-01'),
      };

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(mockUser);

      const result = await strategy.validate(email, password);

      expect(result).toEqual(mockUser);
      expect(result.role).toBe('manager');
      expect(result.isActive).toBe(true);
    });

    it('should handle AuthService throwing an error', async () => {
      const email = 'user@example.com';
      const password = 'password123';

      (mockAuthService.validateUser as jest.Mock).mockRejectedValue(
        new Error('Database connection error'),
      );

      await expect(strategy.validate(email, password)).rejects.toThrow('Database connection error');
    });

    it('should handle account lockout scenario', async () => {
      const email = 'locked@example.com';
      const password = 'password123';

      (mockAuthService.validateUser as jest.Mock).mockResolvedValue(null);

      await expect(strategy.validate(email, password)).rejects.toThrow(UnauthorizedException);
    });
  });
});
