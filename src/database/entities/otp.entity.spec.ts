import { instanceToPlain } from 'class-transformer';
import { Otp } from './otp.entity';

/**
 * Verifies that @Exclude() decorators on the Otp entity correctly suppress
 * sensitive fields when serialized via class-transformer's instanceToPlain().
 *
 * These decorators act as a defense-in-depth layer: if ClassSerializerInterceptor
 * is ever enabled globally, `code` and `attempts` will be automatically excluded
 * from all API responses — preventing OTP codes from leaking via generic
 * serialization paths without requiring additional service-layer guards.
 */
describe('Otp entity serialization', () => {
  let otp: Otp;

  beforeEach(() => {
    otp = new Otp();
    otp.id = 'otp-uuid-1234';
    otp.userId = 'user-uuid-5678';
    otp.type = 'login_mfa';
    otp.expiresAt = new Date('2026-03-09T01:00:00Z');
    otp.isUsed = false;
    otp.createdAt = new Date('2026-03-09T00:00:00Z');

    // Sensitive fields that MUST be excluded
    otp.code = '123456';
    otp.attempts = 2;
  });

  it('should exclude code when serialized', () => {
    const plain = instanceToPlain(otp);
    expect(plain).not.toHaveProperty('code');
  });

  it('should exclude attempts when serialized', () => {
    const plain = instanceToPlain(otp);
    expect(plain).not.toHaveProperty('attempts');
  });

  it('should include safe public fields when serialized', () => {
    const plain = instanceToPlain(otp);

    expect(plain).toHaveProperty('id', 'otp-uuid-1234');
    expect(plain).toHaveProperty('userId', 'user-uuid-5678');
    expect(plain).toHaveProperty('type', 'login_mfa');
    expect(plain).toHaveProperty('expiresAt');
    expect(plain).toHaveProperty('isUsed', false);
    expect(plain).toHaveProperty('createdAt', otp.createdAt);
  });

  it('should not expose any unintended fields (allowlist check)', () => {
    const plain = instanceToPlain(otp);
    // All intended public fields — including the `user` relation which is not @Excluded.
    // Any new field added to Otp without @Exclude() will cause this test to fail,
    // forcing an explicit decision about whether the field should be public.
    const allowedKeys = new Set([
      'id',
      'userId',
      'user', // ManyToOne relation — not excluded, intentionally public
      'type',
      'expiresAt',
      'isUsed',
      'createdAt',
    ]);

    for (const key of Object.keys(plain)) {
      expect(allowedKeys).toContain(key);
    }
  });
});
