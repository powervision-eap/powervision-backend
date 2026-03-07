import { PermissionGuard } from './permission.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, Logger } from '@nestjs/common';
import { RolesService } from '@/modules/roles/roles.service';
import { PERMISSION_KEY } from '@/common/decorators/require-permission.decorator';

describe('PermissionGuard', () => {
  let guard: PermissionGuard;
  let reflector: Reflector;
  let rolesService: jest.Mocked<RolesService>;

  beforeEach(() => {
    reflector = new Reflector();
    rolesService = {
      can: jest.fn(),
    } as unknown as jest.Mocked<RolesService>;
    guard = new PermissionGuard(reflector, rolesService);
  });

  const createMockContext = (user?: {
    roleId?: string;
    id: string;
    role?: string;
    adminAccess?: boolean;
  }): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  describe('Routes without @RequirePermission', () => {
    it('should allow access when no permission requirement is defined', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
      const context = createMockContext({ id: 'user-1', roleId: 'role-1', role: 'Regular_User' });

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(rolesService.can).not.toHaveBeenCalled();
    });
  });

  describe('Unauthenticated requests', () => {
    it('should deny access if user is undefined', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'user_management',
        action: 'read',
      });
      const context = createMockContext(undefined);

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(rolesService.can).not.toHaveBeenCalled();
    });
  });

  describe('adminAccess bypass', () => {
    it('should bypass permission check for users with adminAccess=true', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'user_management',
        action: 'delete',
      });
      const context = createMockContext({
        id: 'admin-1',
        roleId: 'admin-role-1',
        role: 'Super_Admin',
        adminAccess: true,
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(rolesService.can).not.toHaveBeenCalled();
    });
  });

  describe('Modern users (with roleId)', () => {
    it('should check permissions from DB for users with roleId', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'case_management',
        action: 'update',
      });
      rolesService.can.mockResolvedValue(true);
      const context = createMockContext({
        id: 'user-1',
        roleId: 'role-1',
        role: 'EAPCounseling_Counselor',
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(rolesService.can).toHaveBeenCalledWith('role-1', 'case_management', 'update');
    });

    it('should deny access when RolesService.can returns false', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'case_management',
        action: 'delete',
      });
      rolesService.can.mockResolvedValue(false);
      const context = createMockContext({
        id: 'user-1',
        roleId: 'role-1',
        role: 'Regular_User',
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(rolesService.can).toHaveBeenCalledWith('role-1', 'case_management', 'delete');
    });

    it('should call RolesService.can with correct parameters for navigate action', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'scheduler_portal',
        action: 'navigate',
      });
      rolesService.can.mockResolvedValue(true);
      const context = createMockContext({
        id: 'user-1',
        roleId: 'role-1',
        role: 'Regular_User',
      });

      await guard.canActivate(context);

      expect(rolesService.can).toHaveBeenCalledWith('role-1', 'scheduler_portal', 'navigate');
    });
  });

  describe('Users without roleId — hard deny (GAP-17: legacy fallback removed)', () => {
    // The role-name fallback was removed in Sprint 3. All users without roleId
    // are denied regardless of their role string to prevent unintended access.
    // Pre-condition: backfill migration ensures all active users have roleId set.

    it('should DENY access for admin role without roleId (no more legacy bypass)', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'user_management',
        action: 'delete',
      });
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const context = createMockContext({
        id: 'legacy-admin-1',
        roleId: undefined,
        role: 'Super_Admin',
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(rolesService.can).not.toHaveBeenCalled();
      expect(loggerWarnSpy).toHaveBeenCalledWith(expect.stringContaining('legacy-admin-1'));
      loggerWarnSpy.mockRestore();
    });

    it('should DENY InformationSystems_Admin without roleId', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'case_management',
        action: 'read',
      });
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const context = createMockContext({
        id: 'legacy-admin-2',
        roleId: undefined,
        role: 'InformationSystems_Admin',
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(loggerWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('no roleId — access denied'),
      );
      loggerWarnSpy.mockRestore();
    });

    it('should deny access for non-admin user without roleId', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'case_management',
        action: 'read',
      });
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const context = createMockContext({
        id: 'legacy-user-1',
        roleId: undefined,
        role: 'consultant',
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(rolesService.can).not.toHaveBeenCalled();
      expect(loggerWarnSpy).toHaveBeenCalledWith(expect.stringContaining('legacy-user-1'));
      loggerWarnSpy.mockRestore();
    });

    it('should deny access for user with undefined role and no roleId', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'case_management',
        action: 'read',
      });
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
      const context = createMockContext({
        id: 'legacy-user-2',
        roleId: undefined,
        role: undefined,
      });

      const result = await guard.canActivate(context);

      expect(result).toBe(false);
      expect(loggerWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('no roleId — access denied'),
      );
      loggerWarnSpy.mockRestore();
    });
  });

  describe('Reflector integration', () => {
    it('should merge permission metadata from handler and class', async () => {
      const getAllAndOverrideSpy = jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue({
        module: 'user_management',
        action: 'read',
      });
      rolesService.can.mockResolvedValue(true);
      const context = createMockContext({
        id: 'user-1',
        roleId: 'role-1',
        role: 'Regular_User',
      });

      await guard.canActivate(context);

      expect(getAllAndOverrideSpy).toHaveBeenCalledWith(PERMISSION_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
    });
  });
});
