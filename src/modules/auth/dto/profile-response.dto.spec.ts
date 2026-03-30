import { ProfileResponseDto } from './profile-response.dto';

describe('ProfileResponseDto', () => {
  it('should instantiate with all allowed fields', () => {
    const dto = new ProfileResponseDto();
    dto.id = 'user-abc';
    dto.email = 'user@example.com';
    dto.firstName = 'Jane';
    dto.lastName = 'Doe';
    dto.role = 'Regular_User';
    dto.roleId = 'role-uuid';
    dto.isActive = true;
    dto.isFirstLogin = false;
    dto.mfaEnabled = true;
    dto.passwordChangedAt = new Date('2026-01-01');
    dto.avatarUrl = 'https://blob.storage/avatar.jpg';
    dto.createdAt = new Date('2025-01-01');
    dto.updatedAt = new Date('2026-01-01');
    dto.roleEntity = {
      name: 'Regular_User',
      displayName: 'Regular User',
      adminAccess: false,
      cmsAccess: true,
      mobileAccess: true,
      permissionsVersion: 1672531200000,
    };

    expect(dto.id).toBe('user-abc');
    expect(dto.email).toBe('user@example.com');
    expect(dto.firstName).toBe('Jane');
    expect(dto.lastName).toBe('Doe');
    expect(dto.role).toBe('Regular_User');
    expect(dto.roleId).toBe('role-uuid');
    expect(dto.isActive).toBe(true);
    expect(dto.isFirstLogin).toBe(false);
    expect(dto.mfaEnabled).toBe(true);
    expect(dto.passwordChangedAt).toBeInstanceOf(Date);
    expect(dto.avatarUrl).toBe('https://blob.storage/avatar.jpg');
    expect(dto.createdAt).toBeInstanceOf(Date);
    expect(dto.updatedAt).toBeInstanceOf(Date);
    expect(dto.roleEntity?.name).toBe('Regular_User');
    expect(dto.roleEntity?.adminAccess).toBe(false);
  });

  it('should allow null values for optional fields', () => {
    const dto = new ProfileResponseDto();
    dto.id = 'user-xyz';
    dto.email = 'min@example.com';
    dto.firstName = 'Min';
    dto.lastName = 'User';
    dto.role = null;
    dto.roleId = null;
    dto.isActive = true;
    dto.isFirstLogin = true;
    dto.mfaEnabled = false;
    dto.passwordChangedAt = null;
    dto.avatarUrl = null;
    dto.createdAt = new Date();
    dto.updatedAt = new Date();
    dto.roleEntity = null;

    expect(dto.role).toBeNull();
    expect(dto.roleId).toBeNull();
    expect(dto.passwordChangedAt).toBeNull();
    expect(dto.avatarUrl).toBeNull();
    expect(dto.roleEntity).toBeNull();
  });

  it('should NOT have sensitive fields defined on the class', () => {
    const dto = new ProfileResponseDto();
    // These fields must never appear on ProfileResponseDto
    expect((dto as any).passwordHash).toBeUndefined();
    expect((dto as any).refreshToken).toBeUndefined();
    expect((dto as any).failedLoginAttempts).toBeUndefined();
    expect((dto as any).lockedUntil).toBeUndefined();
    expect((dto as any).entraId).toBeUndefined();
    expect((dto as any).deletedAt).toBeUndefined();
    expect((dto as any).deletedBy).toBeUndefined();
  });

  it('should include mfaEnabled as an explicit allowed field', () => {
    const dto = new ProfileResponseDto();
    dto.mfaEnabled = false;
    // This assertion documents the intentional decision to expose mfaEnabled to the owning user
    expect(Object.prototype.hasOwnProperty.call(dto, 'mfaEnabled')).toBe(true);
    expect(dto.mfaEnabled).toBe(false);
  });
});
