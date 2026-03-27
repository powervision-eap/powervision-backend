import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SessionActivityGuard } from './session-activity.guard';
import { User, UserSession } from '@/database/entities';
import { SettingsService } from '@/modules/settings/settings.service';

describe('SessionActivityGuard', () => {
  let guard: SessionActivityGuard;
  let reflector: Reflector;
  let mockSessionRepo: {
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let mockUserRepo: {
    findOne: jest.Mock;
  };
  let mockSettingsService: { getSessionTimeoutConfig: jest.Mock };

  beforeEach(async () => {
    mockSessionRepo = {
      findOne: jest.fn(),
      update: jest.fn(),
    };

    mockUserRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 'user-1', isActive: true }),
    };

    mockSettingsService = {
      getSessionTimeoutConfig: jest.fn().mockResolvedValue({
        adminTimeoutMinutes: 15,
        defaultTimeoutMinutes: 30,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionActivityGuard,
        Reflector,
        { provide: getRepositoryToken(UserSession), useValue: mockSessionRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: SettingsService, useValue: mockSettingsService },
      ],
    }).compile();

    guard = module.get<SessionActivityGuard>(SessionActivityGuard);
    reflector = module.get<Reflector>(Reflector);
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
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

  it('should revoke session for non-admin user after default timeout (30 min)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const oldDate = new Date(Date.now() - 31 * 60 * 1000); // 31 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: oldDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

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
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', {
      lastActivityAt: expect.any(Date),
    });
  });

  it('should allow non-admin session just under default timeout (30 min)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    // Just under 30 minutes — not expired (uses 1s buffer to avoid timing race in CI)
    const boundaryDate = new Date(Date.now() - 30 * 60 * 1000 + 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-2',
      lastActivityAt: boundaryDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
  });

  // ── Role-aware timeout tests ────────────────────────────────────────────────

  it('should revoke admin session after admin timeout (15 min)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const oldDate = new Date(Date.now() - 16 * 60 * 1000); // 16 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: oldDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: true });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', { isRevoked: true });
  });

  it('should allow admin session just under admin timeout (15 min)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 14 * 60 * 1000); // 14 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: true });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', {
      lastActivityAt: expect.any(Date),
    });
  });

  it('should use default timeout for non-admin user even when admin timeout is shorter', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    // 20 minutes ago — exceeds admin timeout (15 min) but not default timeout (30 min)
    const date = new Date(Date.now() - 20 * 60 * 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: date,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
  });

  it('should fall back to hardcoded defaults when SettingsService throws', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    mockSettingsService.getSessionTimeoutConfig.mockRejectedValue(new Error('DB down'));

    // Non-admin user, session 31 minutes ago — exceeds fallback default of 30 min
    const oldDate = new Date(Date.now() - 31 * 60 * 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: oldDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', { isRevoked: true });
  });

  it('should cache settings and not call SettingsService on second request within TTL', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });

    const context1 = createMockContext({ sub: 'user-1', adminAccess: false });
    const context2 = createMockContext({ sub: 'user-1', adminAccess: false });

    await guard.canActivate(context1);
    await guard.canActivate(context2);

    expect(mockSettingsService.getSessionTimeoutConfig).toHaveBeenCalledTimes(1);
  });

  it('should re-fetch settings after cache TTL expires', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });

    const baseTime = Date.now();
    const nowSpy = jest.spyOn(Date, 'now');

    // First request at t=0
    nowSpy.mockReturnValue(baseTime);
    const context1 = createMockContext({ sub: 'user-1', adminAccess: false });
    await guard.canActivate(context1);

    // Second request 61 seconds later — past TTL
    nowSpy.mockReturnValue(baseTime + 61_000);
    const context2 = createMockContext({ sub: 'user-1', adminAccess: false });
    await guard.canActivate(context2);

    expect(mockSettingsService.getSessionTimeoutConfig).toHaveBeenCalledTimes(2);
  });

  // ── GAP-005: isActive re-validation ────────────────────────────────────────

  it('should throw UnauthorizedException and revoke session when user is deactivated', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-1',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    // User is deactivated in DB
    mockUserRepo.findOne.mockResolvedValue({ id: 'user-1', isActive: false });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    // Session must be revoked so subsequent requests (e.g., refresh) are also blocked
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-1', { isRevoked: true });
  });

  it('should throw UnauthorizedException when user record is not found (deleted)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-2',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    // User deleted — findOne returns null
    mockUserRepo.findOne.mockResolvedValue(null);
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
    expect(mockSessionRepo.update).toHaveBeenCalledWith('session-2', { isRevoked: true });
  });

  it('should allow active sessions for active users (isActive check passes)', async () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);
    const recentDate = new Date(Date.now() - 5 * 60 * 1000);
    mockSessionRepo.findOne.mockResolvedValue({
      id: 'session-3',
      lastActivityAt: recentDate,
      isRevoked: false,
    });
    mockSessionRepo.update.mockResolvedValue({ affected: 1 });
    mockUserRepo.findOne.mockResolvedValue({ id: 'user-1', isActive: true });
    const context = createMockContext({ sub: 'user-1', adminAccess: false });

    const result = await guard.canActivate(context);

    expect(result).toBe(true);
  });
});
