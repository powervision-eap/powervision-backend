import { Controller, Post, Get, Body, Ip } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { MobileAuthService } from './mobile-auth.service';
import {
  MobileRegisterDto,
  MobileLoginDto,
  MobileVerifyOtpDto,
  MobileRefreshTokenDto,
  RegisterDependentDto,
} from './dto';

@ApiTags('Mobile Auth')
@Controller('mobile/auth')
export class MobileAuthController {
  constructor(private readonly mobileAuthService: MobileAuthService) {}

  @Post('register')
  @Public()
  @ApiOperation({ summary: 'Employee self-registration via company code' })
  async register(@Body() dto: MobileRegisterDto, @Ip() ip: string) {
    return this.mobileAuthService.register(dto, ip);
  }

  @Post('login')
  @Public()
  @ApiOperation({ summary: 'Employee login with company code + employee number' })
  async login(@Body() dto: MobileLoginDto) {
    return this.mobileAuthService.login(dto);
  }

  @Post('verify-otp')
  @Public()
  @ApiOperation({ summary: 'Verify OTP for mobile login/registration' })
  async verifyOtp(@Body() dto: MobileVerifyOtpDto) {
    return this.mobileAuthService.verifyOtp(dto.tempToken, dto.code);
  }

  @Post('refresh')
  @Public()
  @ApiOperation({ summary: 'Refresh mobile access token' })
  async refreshToken(@Body() dto: MobileRefreshTokenDto) {
    return this.mobileAuthService.refreshToken(dto.refreshToken);
  }

  @Post('consent')
  @ApiOperation({ summary: 'Accept data privacy consent' })
  async acceptConsent(
    @CurrentUser('sub') employeeId: string,
    @Body() body: { version: string; consentText: string },
    @Ip() ip: string,
  ) {
    return this.mobileAuthService.acceptConsent(employeeId, body.version, body.consentText, ip);
  }

  @Get('consent')
  @ApiOperation({ summary: 'Get consent history' })
  async getConsent(@CurrentUser('sub') employeeId: string) {
    return this.mobileAuthService.getConsent(employeeId);
  }

  @Post('register-dependent')
  @ApiOperation({ summary: 'Register a dependent using time-limited code' })
  async registerDependent(
    @CurrentUser('sub') employeeId: string,
    @Body() dto: RegisterDependentDto,
  ) {
    return this.mobileAuthService.registerDependent(employeeId, dto);
  }
}
