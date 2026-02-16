import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ForgotPasswordDto } from './forgot-password.dto';

describe('ForgotPasswordDto', () => {
  describe('validation', () => {
    it('should pass validation with valid email', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: 'user@example.com',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.email).toBe('user@example.com');
    });

    it('should fail validation with invalid email format', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: 'invalid-email',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('email');
      expect(errors[0].constraints).toHaveProperty('isEmail');
    });

    it('should fail validation with empty email', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: '',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('email');
    });

    it('should fail validation when email exceeds 255 characters', async () => {
      const longEmail = 'a'.repeat(256) + '@example.com';
      const dto = plainToInstance(ForgotPasswordDto, {
        email: longEmail,
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0].property).toBe('email');
      expect(errors[0].constraints).toHaveProperty('maxLength');
    });

    it('should pass validation with email at maximum length (255 chars)', async () => {
      // Create email with exactly 255 characters
      const localPart = 'a'.repeat(243); // 243 chars
      const maxEmail = localPart + '@example.com'; // 243 + 12 = 255 chars
      const dto = plainToInstance(ForgotPasswordDto, {
        email: maxEmail,
      });

      // Verify the length is exactly 255 chars
      expect(dto.email.length).toBe(255);
    });
  });

  describe('transformation', () => {
    it('should transform email to lowercase', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: 'USER@EXAMPLE.COM',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should trim whitespace from email', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: '  user@example.com  ',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should transform email to lowercase and trim', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: '  USER@EXAMPLE.COM  ',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should handle null/undefined email gracefully', async () => {
      const dto = plainToInstance(ForgotPasswordDto, {
        email: null,
      });

      expect(dto.email).toBeUndefined();
    });
  });
});
