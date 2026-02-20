import { plainToInstance } from 'class-transformer';
import { ResendOtpDto } from './resend-otp.dto';

describe('ResendOtpDto', () => {
  it('should lowercase and trim the email via @Transform', () => {
    const dto = plainToInstance(ResendOtpDto, { email: '  TEST@EXAMPLE.COM  ' });
    expect(dto.email).toBe('test@example.com');
  });
});
