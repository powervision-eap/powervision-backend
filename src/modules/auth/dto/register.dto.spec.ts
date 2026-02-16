import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { RegisterDto } from './register.dto';

describe('RegisterDto', () => {
  describe('validation', () => {
    it('should pass validation with valid data', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
      expect(dto.email).toBe('user@example.com');
      expect(dto.password).toBe('Password123!');
      expect(dto.firstName).toBe('John');
      expect(dto.lastName).toBe('Doe');
    });

    it('should fail validation with invalid email format', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'invalid-email',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
      expect(emailError!.constraints).toHaveProperty('isEmail');
    });

    it('should fail validation when email exceeds 255 characters', async () => {
      const longEmail = 'a'.repeat(256) + '@example.com';
      const dto = plainToInstance(RegisterDto, {
        email: longEmail,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const emailError = errors.find((e) => e.property === 'email');
      expect(emailError).toBeDefined();
      expect(emailError!.constraints).toHaveProperty('maxLength');
    });

    it('should fail validation when password is less than 8 characters', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Pass1!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('minLength');
    });

    it('should fail validation when password lacks uppercase letter', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('matches');
    });

    it('should fail validation when password lacks lowercase letter', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'PASSWORD123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('matches');
    });

    it('should fail validation when password lacks number', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password!',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('matches');
    });

    it('should fail validation when password lacks special character', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123',
        firstName: 'John',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const passwordError = errors.find((e) => e.property === 'password');
      expect(passwordError).toBeDefined();
      expect(passwordError!.constraints).toHaveProperty('matches');
      expect(passwordError!.constraints!.matches).toContain(
        'Password must contain uppercase, lowercase, number, and special character',
      );
    });

    it('should pass validation with all special characters', async () => {
      const specialChars = ['@', '$', '!', '%', '*', '?', '&'];

      for (const char of specialChars) {
        const dto = plainToInstance(RegisterDto, {
          email: 'user@example.com',
          password: `Password123${char}`,
          firstName: 'John',
          lastName: 'Doe',
        });

        const errors = await validate(dto);

        expect(errors.length).toBe(0);
      }
    });

    it('should fail validation when firstName exceeds 100 characters', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'a'.repeat(101),
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const firstNameError = errors.find((e) => e.property === 'firstName');
      expect(firstNameError).toBeDefined();
      expect(firstNameError!.constraints).toHaveProperty('maxLength');
    });

    it('should fail validation when lastName exceeds 100 characters', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'a'.repeat(101),
      });

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      const lastNameError = errors.find((e) => e.property === 'lastName');
      expect(lastNameError).toBeDefined();
      expect(lastNameError!.constraints).toHaveProperty('maxLength');
    });

    it('should pass validation with firstName and lastName at maximum length (100 chars)', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'a'.repeat(100),
        lastName: 'b'.repeat(100),
      });

      const errors = await validate(dto);

      expect(errors.length).toBe(0);
    });

    it('should allow empty firstName (no @IsNotEmpty decorator)', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: '',
        lastName: 'Doe',
      });

      const errors = await validate(dto);

      // Empty strings pass @IsString() validation
      expect(errors.length).toBe(0);
    });

    it('should allow empty lastName (no @IsNotEmpty decorator)', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: 'John',
        lastName: '',
      });

      const errors = await validate(dto);

      // Empty strings pass @IsString() validation
      expect(errors.length).toBe(0);
    });

    it('should fail validation when required fields are missing', async () => {
      const dto = plainToInstance(RegisterDto, {});

      const errors = await validate(dto);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors.some((e) => e.property === 'email')).toBe(true);
      expect(errors.some((e) => e.property === 'password')).toBe(true);
      expect(errors.some((e) => e.property === 'firstName')).toBe(true);
      expect(errors.some((e) => e.property === 'lastName')).toBe(true);
    });
  });

  describe('transformation', () => {
    it('should transform email to lowercase', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'USER@EXAMPLE.COM',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should trim whitespace from email', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: '  user@example.com  ',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should transform email to lowercase and trim', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: '  USER@EXAMPLE.COM  ',
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      expect(dto.email).toBe('user@example.com');
    });

    it('should not transform password', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: '  Password123!  ',
        firstName: 'John',
        lastName: 'Doe',
      });

      expect(dto.password).toBe('  Password123!  ');
    });

    it('should not transform firstName or lastName', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: 'user@example.com',
        password: 'Password123!',
        firstName: '  John  ',
        lastName: '  Doe  ',
      });

      expect(dto.firstName).toBe('  John  ');
      expect(dto.lastName).toBe('  Doe  ');
    });

    it('should handle null/undefined email gracefully', async () => {
      const dto = plainToInstance(RegisterDto, {
        email: null,
        password: 'Password123!',
        firstName: 'John',
        lastName: 'Doe',
      });

      expect(dto.email).toBeUndefined();
    });
  });
});
