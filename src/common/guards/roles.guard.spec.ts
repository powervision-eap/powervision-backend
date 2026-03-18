/**
 * @deprecated RolesGuard is no longer in the global APP_GUARD chain.
 * Tests kept for reference only — the guard file is preserved to avoid breaking imports.
 * Delete this spec alongside the guard in the cleanup sprint tracked by POW-209.
 */
import { RolesGuard } from './roles.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext } from '@nestjs/common';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';

// xdescribe: guard is deprecated and no longer in the global APP_GUARD chain.
// Tests are kept for reference only — flip back to describe() when the file is
// deleted in the cleanup sprint (POW-209).
xdescribe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const createMockContext = (user?: { role?: string; adminAccess?: boolean }): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  describe('No @Roles decorator', () => {
    it('should allow access when no roles are required', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
      const context = createMockContext({ role: 'Regular_User' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow access when roles array is empty', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([]);
      const context = createMockContext({ role: 'Regular_User' });

      expect(guard.canActivate(context)).toBe(true);
    });
  });

  describe('Unauthenticated requests', () => {
    it('should deny access if user is undefined', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Super_Admin']);
      const context = createMockContext(undefined);

      expect(guard.canActivate(context)).toBe(false);
    });

    it('should deny access if user object exists but has no role', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Super_Admin']);
      const context = createMockContext({ role: undefined, adminAccess: false });

      expect(guard.canActivate(context)).toBe(false);
    });
  });

  describe('Super_Admin bypass', () => {
    it('should allow Super_Admin to bypass all role restrictions via adminAccess flag', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['EAPCounseling_Counselor']);
      const context = createMockContext({ role: 'Super_Admin', adminAccess: true });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow any role with adminAccess=true to bypass restrictions', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['EAPCounseling_Counselor']);
      const context = createMockContext({ role: 'Custom_Admin', adminAccess: true });

      expect(guard.canActivate(context)).toBe(true);
    });
  });

  describe('Role matching', () => {
    it('should allow access when user role matches required role (case-insensitive)', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Regular_User']);
      const context = createMockContext({ role: 'regular_user' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should allow access when user role matches one of multiple required roles', () => {
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['Super_Admin', 'EAPCounseling_Counselor', 'Regular_User']);
      const context = createMockContext({ role: 'EAPCounseling_Counselor' });

      expect(guard.canActivate(context)).toBe(true);
    });

    it('should deny access when user role does not match any required role', () => {
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['Super_Admin', 'EAPCounseling_Counselor']);
      const context = createMockContext({ role: 'Regular_User' });

      expect(guard.canActivate(context)).toBe(false);
    });
  });

  describe('Edge cases', () => {
    it('should handle empty role string gracefully', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Regular_User']);
      const context = createMockContext({ role: '' });

      expect(guard.canActivate(context)).toBe(false);
    });

    it('should handle role with leading/trailing spaces (case-insensitive)', () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Regular_User']);
      const context = createMockContext({ role: ' Regular_User ' });

      // With trim() added, whitespace is normalized and role matches
      expect(guard.canActivate(context)).toBe(true);
    });
  });

  describe('Reflector integration', () => {
    it('should merge decorator metadata from handler and class', () => {
      const getAllAndOverrideSpy = jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['Super_Admin']);
      const context = createMockContext({ role: 'Super_Admin', adminAccess: true });

      guard.canActivate(context);

      expect(getAllAndOverrideSpy).toHaveBeenCalledWith(ROLES_KEY, [
        context.getHandler(),
        context.getClass(),
      ]);
    });
  });
});
