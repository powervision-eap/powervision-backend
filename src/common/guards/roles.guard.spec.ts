import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';
import { ROLES_KEY } from '@/common/decorators';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  const createMockExecutionContext = (user?: { role: string }): ExecutionContext => {
    return {
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue({ user }),
      }),
      getArgs: jest.fn(),
      getArgByIndex: jest.fn(),
      switchToRpc: jest.fn(),
      switchToWs: jest.fn(),
      getType: jest.fn(),
    } as unknown as ExecutionContext;
  };

  describe('canActivate', () => {
    it('should return true when no roles are required', () => {
      const context = createMockExecutionContext({ role: 'admin' });
      const spy = jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

      const result = guard.canActivate(context);

      expect(result).toBe(true);

      expect(spy).toHaveBeenCalledWith(ROLES_KEY, [context.getHandler(), context.getClass()]);
    });

    it('should return true when required roles array is empty', () => {
      const context = createMockExecutionContext({ role: 'admin' });
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([]);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return false when user is not present', () => {
      const context = createMockExecutionContext();
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);

      const result = guard.canActivate(context);

      expect(result).toBe(false);
    });

    it('should return true for super_admin regardless of required roles', () => {
      const context = createMockExecutionContext({ role: 'super_admin' });
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'manager']);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return true when user role matches required role', () => {
      const context = createMockExecutionContext({ role: 'admin' });
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'manager']);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should return false when user role does not match required roles', () => {
      const context = createMockExecutionContext({ role: 'consultant' });
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin', 'manager']);

      const result = guard.canActivate(context);

      expect(result).toBe(false);
    });

    it('should check both handler and class for @Roles() decorator', () => {
      const context = createMockExecutionContext({ role: 'admin' });
      const spy = jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['admin']);

      guard.canActivate(context);

      expect(spy).toHaveBeenCalledWith(ROLES_KEY, [context.getHandler(), context.getClass()]);
    });

    it('should return true when one of multiple required roles matches', () => {
      const context = createMockExecutionContext({ role: 'manager' });
      jest
        .spyOn(reflector, 'getAllAndOverride')
        .mockReturnValue(['admin', 'manager', 'consultant']);

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });
  });
});
