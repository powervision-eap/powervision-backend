import { ExecutionContext } from '@nestjs/common';
import { ThrottleBehindLoginGuard } from './throttle-behind-login.guard';

describe('ThrottleBehindLoginGuard', () => {
  let guard: ThrottleBehindLoginGuard;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(() => {
    // Create guard with minimal required dependencies
    guard = new ThrottleBehindLoginGuard(
      { throttlers: [{ ttl: 60, limit: 10 }] },
      {} as any,
      {} as any,
    );
  });

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  describe('canActivate', () => {
    it('should return true immediately in test environment', async () => {
      process.env.NODE_ENV = 'test';
      const context = {} as ExecutionContext;
      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('should call super.canActivate in non-test environment', async () => {
      process.env.NODE_ENV = 'development';
      const superSpy = jest
        .spyOn(Object.getPrototypeOf(ThrottleBehindLoginGuard.prototype), 'canActivate')
        .mockResolvedValue(true);
      const context = {} as ExecutionContext;
      await guard.canActivate(context);
      expect(superSpy).toHaveBeenCalled();
      superSpy.mockRestore();
    });
  });

  describe('getTracker', () => {
    it('should return user sub (ID) when user is authenticated', async () => {
      const req = {
        user: { sub: 'user-123' },
        ip: '192.168.1.1',
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('user-123');
    });

    it('should return IP address when user is not authenticated', async () => {
      const req = {
        ip: '192.168.1.1',
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('192.168.1.1');
    });

    it('should return IP address when user object exists but sub is undefined', async () => {
      const req = {
        user: {},
        ip: '192.168.1.1',
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('192.168.1.1');
    });

    it('should return IP address when user object exists but sub is null', async () => {
      const req = {
        user: { sub: null },
        ip: '192.168.1.1',
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('192.168.1.1');
    });

    it('should handle missing IP address', async () => {
      const req = {
        user: {},
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('unknown');
    });

    it('should prefer user sub over IP when both are present', async () => {
      const req = {
        user: { sub: 'user-456' },
        ip: '10.0.0.1',
      };

      const tracker = await guard['getTracker'](req);

      expect(tracker).toBe('user-456');
    });
  });
});
