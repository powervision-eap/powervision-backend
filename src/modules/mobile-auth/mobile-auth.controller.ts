import { Controller, Post, Get, Body, Ip, Headers } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { resolveIp } from '@/common/utils';
import { MobileAuthService } from './mobile-auth.service';
import {
  MobileRegisterDto,
  MobileLoginDto,
  MobileVerifyOtpDto,
  MobileRefreshTokenDto,
  RegisterDependentDto,
  AcceptConsentDto,
} from './dto';

@ApiTags('Mobile Auth')
@Controller('mobile/auth')
export class MobileAuthController {
  constructor(private readonly mobileAuthService: MobileAuthService) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Employee self-registration via company code' })
  async register(
    @Body() dto: MobileRegisterDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.mobileAuthService.register(dto, resolveIp(xff, ip), userAgent);
  }

  @Post('login')
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Employee login with company code + employee number' })
  async login(
    @Body() dto: MobileLoginDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.mobileAuthService.login(dto, resolveIp(xff, ip), userAgent);
  }

  @Post('verify-otp')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Verify OTP for mobile login/registration' })
  async verifyOtp(
    @Body() dto: MobileVerifyOtpDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.mobileAuthService.verifyOtp(dto.tempToken, dto.code, resolveIp(xff, ip), userAgent);
  }

  @Post('refresh')
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Refresh mobile access token' })
  async refreshToken(
    @Body() dto: MobileRefreshTokenDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.mobileAuthService.refreshToken(dto.refreshToken, resolveIp(xff, ip), userAgent);
  }

  @Post('consent')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Accept data privacy consent' })
  async acceptConsent(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: AcceptConsentDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.mobileAuthService.acceptConsent(
      employeeId,
      dto.version,
      dto.consentText,
      resolveIp(xff, ip),
      userAgent,
    );
  }

  @Get('consent')
  @RequirePermission('mobile_client_portal', 'read')
  @ApiOperation({ summary: 'Get consent history' })
  async getConsent(@CurrentUser('sub') employeeId: string) {
    return this.mobileAuthService.getConsent(employeeId);
  }

  @Post('register-dependent')
  @RequirePermission('mobile_client_portal', 'create')
  @ApiOperation({ summary: 'Register a dependent using time-limited code' })
  async registerDependent(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RegisterDependentDto,
  ) {
    return this.mobileAuthService.registerDependent(employeeId, dto);
  }
}
