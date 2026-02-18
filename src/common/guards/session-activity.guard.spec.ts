import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SessionActivityGuard } from './session-activity.guard';
import { UserSession } from '@/database/entities';

describe('SessionActivityGuard', () => {
  let guard: SessionActivityGuard;
  let reflector: Reflector;
  let mockSessionRepo: {
    findOne: jest.Mock;
    update: jest.Mock;
  };

  beforeEach(async () => {
    mockSessionRepo = {
      findOne: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionActivityGuard,
        Reflector,
        { provide: getRepositoryToken(UserSession), useValue: mockSessionRepo },
      ],
    }).compile();

    guard = module.get<SessionActivityGuard>(SessionActivityGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  const createMockContext = (user?: Record<string, any>): ExecutionContext => {
    const request = { user };
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
    } as unknown as ExecutionContext;
  };

  it('should be defined', () => {
    expect(guard).toBeDefined();
  });

  it('should allow public routes', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
    const context = createMockContext();

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.findOne).not.toHaveBeenCalled();
  });

  it('should allow requests without user (let JwtAuthGuard handle)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const context = createMockContext(undefined);

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.findOne).not.toHaveBeenCalled();
  });

  it('should allow requests with user but no sub', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const context = createMockContext({});

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.findOne).not.toHaveBeenCalled();
  });

  it('should allow temp tokens with purpose (MFA, password change)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const context = createMockContext({ sub: 'user-1', purpose: 'mfa-verification' });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.findOne).not.toHaveBeenCalled();
  });

  it('should throw if no active session found', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    mockSessionRepo.findOne.mockResolvedValue(null);
    const context = createMockContext({ sub: 'user-1' });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(mockSessionRepo.findOne).toHaveBeenCalledWith({
      where: { userId: 'user-1', isRevoked: false },
      order: { lastActivityAt: 'DESC' },
    });
  });

  it('should throw and revoke session if inactive for more than 30 minutes', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const oldDate = new Date(Date.now() - 31 * 60 * 1000); // 31 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: oldDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1' });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', { isRevoked: true });
  });

  it('should allow active session and update lastActivityAt', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1' });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', {
      lastActivityAt: expect.any(Date),
    });
  });

  it('should allow session exactly at 30 minute boundary', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    // Just under 30 minutes — not expired (uses 1s buffer to avoid timing race in CI)
    const boundaryDate = new Date(Date.now() - 30 * 60 * 1000 + 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-2',
      lastActivityAt: boundaryDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1' });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
  });
});
