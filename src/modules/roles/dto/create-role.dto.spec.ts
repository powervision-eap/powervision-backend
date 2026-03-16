import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateRoleDto } from './create-role.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateRoleDto {
  return plainToInstance(CreateRoleDto, {
    name: 'eap_counselor',
    displayName: 'EAP Counselor',
    ...overrides,
  });
}

describe('CreateRoleDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        description: 'Provides counseling services to employees.',
        isActive: true,
        adminAccess: false,
        cmsAccess: true,
        mobileAccess: false,
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('name', () => {
    it('should fail when name is missing', async () => {
      const errors = await validate(makeDto({ name: undefined }));
      expect(errors.filter((e) => e.property === 'name').length).toBeGreaterThan(0);
    });

    it('should accept name at exactly 50 characters', async () => {
      const errors = await validate(makeDto({ name: 'a'.repeat(50) }));
      expect(errors.filter((e) => e.property === 'name')).toHaveLength(0);
    });

    it('should reject name longer than 50 characters', async () => {
      const errors = await validate(makeDto({ name: 'a'.repeat(51) }));
      expect(errors.filter((e) => e.property === 'name').length).toBeGreaterThan(0);
    });
  });

  describe('displayName', () => {
    it('should fail when displayName is missing', async () => {
      const errors = await validate(makeDto({ displayName: undefined }));
      expect(errors.filter((e) => e.property === 'displayName').length).toBeGreaterThan(0);
    });

    it('should accept displayName at exactly 100 characters', async () => {
      const errors = await validate(makeDto({ displayName: 'b'.repeat(100) }));
      expect(errors.filter((e) => e.property === 'displayName')).toHaveLength(0);
    });

    it('should reject displayName longer than 100 characters', async () => {
      const errors = await validate(makeDto({ displayName: 'b'.repeat(101) }));
      expect(errors.filter((e) => e.property === 'displayName').length).toBeGreaterThan(0);
    });
  });

  describe('description', () => {
    it('should accept description at exactly 500 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(500) }));
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });

    it('should reject description longer than 500 characters', async () => {
      const errors = await validate(makeDto({ description: 'd'.repeat(501) }));
      expect(errors.filter((e) => e.property === 'description').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'description')).toHaveLength(0);
    });
  });

  describe('boolean flags', () => {
    const boolFlags = ['isActive', 'adminAccess', 'cmsAccess', 'mobileAccess'];

    for (const flag of boolFlags) {
      it(`${flag} should be optional`, async () => {
        const errors = await validate(makeDto());
        expect(errors.filter((e) => e.property === flag)).toHaveLength(0);
      });
    }
  });
});
