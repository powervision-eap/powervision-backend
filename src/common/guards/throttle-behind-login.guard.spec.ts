import { ThrottleBehindLoginGuard } from './throttle-behind-login.guard';

describe('ThrottleBehindLoginGuard', () => {
  let guard: ThrottleBehindLoginGuard;

  beforeEach(() => {
    // Create guard with minimal required dependencies
    guard = new ThrottleBehindLoginGuard(
      { throttlers: [{ ttl: 60, limit: 10 }] },
      {} as any,
      {} as any,
    );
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
