import { instanceToPlain } from 'class-transformer';
import { User } from './user.entity';

/**
 * Verifies that @Exclude() decorators on the User entity correctly suppress
 * sensitive fields when serialized via class-transformer's instanceToPlain().
 *
 * These decorators act as a defense-in-depth layer: if ClassSerializerInterceptor
 * is ever enabled globally, these fields will be automatically excluded from all
 * API responses without requiring additional service-layer changes.
 *
 * Note on `mfaEnabled`: this test correctly asserts that @Exclude() hides it
 * from class-transformer serialization. The /api/auth/me endpoint intentionally
 * exposes it via explicit JS destructuring in AuthService.getProfile() — that
 * path bypasses ClassSerializerInterceptor entirely and is tested separately in
 * auth.service.spec.ts ("getProfile — field inclusion/exclusion").
 */
describe('User entity serialization', () => {
  let user: User;

  beforeEach(() => {
    user = new User();
    user.id = 'test-uuid-1234';
    user.email = 'test@example.com';
    user.firstName = 'Test';
    user.lastName = 'User';
    user.role = 'Super_Admin';
    user.roleId = 'role-uuid-1234';
    user.isActive = true;
    user.isFirstLogin = false;
    user.avatarUrl = 'https://blob.example.com/avatar.jpg';
    user.passwordChangedAt = null;
    user.isProvider = false;

    // Sensitive fields that MUST be excluded
    user.passwordHash = '$2b$10$supersecrethashedpassword';
    user.refreshToken = 'super-secret-refresh-token';
    user.mfaEnabled = true;
    user.failedLoginAttempts = 3;
    user.lockedUntil = new Date('2026-03-08T10:00:00Z');
    user.entraId = 'entra-object-id-secret';
  });

  it('should exclude passwordHash when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('passwordHash');
  });

  it('should exclude refreshToken when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('refreshToken');
  });

  it('should exclude mfaEnabled when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('mfaEnabled');
  });

  it('should exclude failedLoginAttempts when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('failedLoginAttempts');
  });

  it('should exclude lockedUntil when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('lockedUntil');
  });

  it('should exclude entraId when serialized', () => {
    const plain = instanceToPlain(user);
    expect(plain).not.toHaveProperty('entraId');
  });

  it('should include safe public fields when serialized', () => {
    const plain = instanceToPlain(user);

    expect(plain).toHaveProperty('id', 'test-uuid-1234');
    expect(plain).toHaveProperty('email', 'test@example.com');
    expect(plain).toHaveProperty('firstName', 'Test');
    expect(plain).toHaveProperty('lastName', 'User');
    expect(plain).toHaveProperty('role', 'Super_Admin');
    expect(plain).toHaveProperty('roleId', 'role-uuid-1234');
    expect(plain).toHaveProperty('isActive', true);
    expect(plain).toHaveProperty('isFirstLogin', false);
    expect(plain).toHaveProperty('avatarUrl', 'https://blob.example.com/avatar.jpg');
    expect(plain).toHaveProperty('passwordChangedAt', null);
  });

  it('should not expose any unintended fields (allowlist check)', () => {
    const plain = instanceToPlain(user);

    // All keys present on the serialized object must be in this set.
    // Any future field added to User without @Exclude() will cause this test to fail,
    // forcing an explicit decision about whether the field should be public.
    const allowedKeys = new Set([
      // BaseEntity audit fields (all public — no @Exclude())
      'id',
      'createdAt',
      'createdBy',
      'updatedAt',
      'updatedBy',
      'deletedAt',
      // User profile fields
      'email',
      'firstName',
      'lastName',
      'role',
      'roleId',
      'roleEntity', // ManyToOne relation — not excluded, intentionally public
      'isActive',
      'isFirstLogin',
      'passwordChangedAt',
      'avatarUrl',
      'isProvider',
      'isHrPoc',
      'accountId',
      'account', // ManyToOne relation — not excluded, intentionally public
    ]);

    for (const key of Object.keys(plain)) {
      expect(allowedKeys).toContain(key);
    }
  });
});
