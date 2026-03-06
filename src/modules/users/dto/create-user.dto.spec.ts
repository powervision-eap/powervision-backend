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
});
