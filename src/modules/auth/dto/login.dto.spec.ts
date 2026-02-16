import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { LoginDto } from './login.dto';

describe('LoginDto', () => {
  describe('validation', () => {
    it('should pass validation with valid email and password', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
        password: 'password123',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.email).toBe('user@example.com');
      expect(dto.password).toBe('password123');
    });

    it('should fail validation with invalid email format', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'invalid-email',
        password: 'password123',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
      expect(emailError!.constraints).toHaveProperty('isEmail');
    });

    it('should fail validation with empty email', async () => {
      const dto = plainToInstance(LoginDto, {
        email: '',
        password: 'password123',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
    });

    it('should fail validation when email exceeds 255 characters', async () => {
      const longEmail = 'a'.repeat(256) + '@example.com';
      const dto = plainToInstance(LoginDto, {
        email: longEmail,
        password: 'password123',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
      expect(emailError!.constraints).toHaveProperty('maxLength');
    });

    it('should fail validation when password is less than 8 characters', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
        password: 'short',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('minLength');
    });

    it('should pass validation with password at minimum length (8 chars)', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
        password: '12345678',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
    });

    it('should fail validation when password is empty', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
        password: '',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
    });

    it('should fail validation when email is missing', async () => {
      const dto = plainToInstance(LoginDto, {
        password: 'password123',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
    });

    it('should fail validation when password is missing', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
    });
  });

  describe('transformation', () => {
    it('should transform email to lowercase', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'USER@EXAMPLE.COM',
        password: 'password123',
      });

      expect(dto.email).toBe('user@example.com');
      expect(dto.password).toBe('password123');
    });

    it('should trim whitespace from email', async () => {
      const dto = plainToInstance(LoginDto, {
        email: '  user@example.com  ',
        password: 'password123',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should transform email to lowercase and trim', async () => {
      const dto = plainToInstance(LoginDto, {
        email: '  USER@EXAMPLE.COM  ',
        password: 'password123',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should not transform password', async () => {
      const dto = plainToInstance(LoginDto, {
        email: 'user@example.com',
        password: '  Password123  ',
      });

      expect(dto.password).toBe('  Password123  ');
    });

    it('should handle null/undefined email gracefully', async () => {
      const dto = plainToInstance(LoginDto, {
        email: null,
        password: 'password123',
      });

      expect(dto.email).toBeUndefined();
    });
  });
});
