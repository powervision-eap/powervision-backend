import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateUserDto } from './create-user.dto';

describe('CreateUserDto', () => {
  function toDto(plain: Record<string, unknown>): CreateUserDto {
    return plainToInstance(CreateUserDto, plain);
  }

  it('should transform email to lowercase and trimmed', () => {
    const dto = toDto({ email: '  Test@Example.COM  ' });
    expect(dto.email).toBe('test@example.com');
  });

  it('should reject invalid email', async () => {
    const dto = toDto({ email: 'not-an-email' });
    const errors = await validate(dto, { whitelist: true });
    const emailError = errors.find((e) => e.property === 'email');
    expect(emailError).toBeDefined();
  });

  it('should accept valid email', async () => {
    const dto = toDto({ email: 'user@example.com', firstName: 'A', lastName: 'B' });
    const errors = await validate(dto, { whitelist: true, skipMissingProperties: true });
    const emailError = errors.find((e) => e.property === 'email');
    expect(emailError).toBeUndefined();
  });

  describe('password strength validation', () => {
    it('should reject password shorter than 12 characters', async () => {
      const dto = toDto({
        email: 'u@example.com',
        firstName: 'A',
        lastName: 'B',
        password: 'Short1!aB',
      });
      const errors = await validate(dto);
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeDefined();
    });

    it('should reject password without uppercase', async () => {
      const dto = toDto({
        email: 'u@example.com',
        firstName: 'A',
        lastName: 'B',
        password: 'alllowercase1!',
      });
      const errors = await validate(dto);
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeDefined();
    });

    it('should reject password without special character', async () => {
      const dto = toDto({
        email: 'u@example.com',
        firstName: 'A',
        lastName: 'B',
        password: 'NoSpecialChar1A',
      });
      const errors = await validate(dto);
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeDefined();
    });

    it('should reject password with disallowed characters (injection)', async () => {
      const dto = toDto({
        email: 'u@example.com',
        firstName: 'A',
        lastName: 'B',
        password: 'MyPass123!@<script>',
      });
      const errors = await validate(dto);
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeDefined();
    });

    it('should accept valid strong password', async () => {
      const dto = toDto({
        email: 'u@example.com',
        firstName: 'A',
        lastName: 'B',
        password: 'MyStr0ng!Pass#',
      });
      const errors = await validate(dto);
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeUndefined();
    });

    it('should allow missing password (optional, auto-generated)', async () => {
      const dto = toDto({ email: 'u@example.com', firstName: 'A', lastName: 'B' });
      const errors = await validate(dto, { skipMissingProperties: true });
      const pwdError = errors.find((e) => e.property === 'password');
      expect(pwdError).toBeUndefined();
    });
  });
});
