import { resolveIp } from './ip.util';

describe('resolveIp', () => {
  describe('X-Forwarded-For takes priority', () => {
    it('returns the first entry of a multi-hop XFF header', () => {
      expect(resolveIp('203.0.113.1, 10.0.0.1, 172.16.0.5', '10.0.0.1')).toBe('203.0.113.1');
    });

    it('trims whitespace from the XFF first entry', () => {
      expect(resolveIp('  99.88.77.66 , 10.0.0.1', '10.0.0.5')).toBe('99.88.77.66');
    });

    it('returns a single-entry XFF header directly', () => {
      expect(resolveIp('8.8.8.8', '10.0.0.1')).toBe('8.8.8.8');
    });
  });

  describe('falls back to req.ip when XFF is absent or empty', () => {
    it('uses req.ip when XFF is undefined', () => {
      expect(resolveIp(undefined, '192.168.1.1')).toBe('192.168.1.1');
    });

    it('uses req.ip when XFF is an empty string', () => {
      expect(resolveIp('', '192.168.1.1')).toBe('192.168.1.1');
    });

    it('uses req.ip when XFF is whitespace-only', () => {
      expect(resolveIp('   ', '10.1.2.3')).toBe('10.1.2.3');
    });
  });

  describe('graceful degradation', () => {
    it('returns undefined when both XFF and ip are undefined', () => {
      expect(resolveIp(undefined, undefined)).toBeUndefined();
    });

    it('returns undefined when both XFF and ip are empty strings', () => {
      expect(resolveIp('', '')).toBeUndefined();
    });
  });
});
