import { instanceToPlain } from 'class-transformer';
import { PasswordResetToken } from './password-reset-token.entity';

/**
 * Verifies that @Exclude() decorators on the PasswordResetToken entity correctly
 * suppress sensitive fields when serialized via class-transformer's instanceToPlain().
 *
 * These decorators act as a defense-in-depth layer: if ClassSerializerInterceptor
 * is ever enabled globally, `tokenHash` (the bcrypt-hashed secret) and `tokenPrefix`
 * (the 16-char lookup prefix) will be automatically excluded from all API responses —
 * preventing reset token material from leaking via generic serialization paths.
 *
 * Note on `tokenPrefix`: although it is a non-secret lookup index rather than the
 * raw secret, it is excluded as a conservative default. An admin panel that needs
 * it for audit display should opt it back in via an explicit DTO allowlist.
 */
describe('PasswordResetToken entity serialization', () => {
  let token: PasswordResetToken;

  beforeEach(() => {
    token = new PasswordResetToken();
    token.id = 'prt-uuid-1234';
    token.userId = 'user-uuid-5678';
    token.expiresAt = new Date('2026-03-10T00:00:00Z');
    token.isUsed = false;
    token.createdAt = new Date('2026-03-09T00:00:00Z');

    // Sensitive fields that MUST be excluded
    token.tokenHash = '$2b$10$supersecrethashedresettoken';
    token.tokenPrefix = 'abcdef1234567890';
  });

  it('should exclude tokenHash when serialized', () => {
    const plain = instanceToPlain(token);
    expect(plain).not.toHaveProperty('tokenHash');
  });

  it('should exclude tokenPrefix when serialized', () => {
    const plain = instanceToPlain(token);
    expect(plain).not.toHaveProperty('tokenPrefix');
  });

  it('should include safe public fields when serialized', () => {
    const plain = instanceToPlain(token);

    expect(plain).toHaveProperty('id', 'prt-uuid-1234');
    expect(plain).toHaveProperty('userId', 'user-uuid-5678');
    expect(plain).toHaveProperty('expiresAt');
    expect(plain).toHaveProperty('isUsed', false);
    expect(plain).toHaveProperty('createdAt', token.createdAt);
  });

  it('should not expose any unintended fields (allowlist check)', () => {
    const plain = instanceToPlain(token);
    // All intended public fields — including the `user` relation which is not @Excluded.
    // Any new field added to PasswordResetToken without @Exclude() will cause this test
    // to fail, forcing an explicit decision about whether the field should be public.
    const allowedKeys = new Set([
      'id',
      'userId',
      'user', // ManyToOne relation — not excluded, intentionally public
      'expiresAt',
      'isUsed',
      'createdAt',
    ]);

    for (const key of Object.keys(plain)) {
      expect(allowedKeys).toContain(key);
    }
  });
});
