import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Query,
  UnauthorizedException,
  BadRequestException,
  Ip,
  Headers,
  ParseIntPipe,
  DefaultValuePipe,
  Req,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  VerifyMfaDto,
  SetInitialPasswordDto,
  ResendOtpDto,
  UpdateSelfDto,
} from './dto';
import { Public, CurrentUser, NoCache, Roles } from '@/common/decorators';
import { resolveIp } from '@/common/utils';
import { User } from '@/database/entities';

/**
 * Augmented FastifyRequest with the `@fastify/multipart` file() method.
 * Extracted from the inline cast so TypeScript-safe changes to the multipart
 * API surface require only one update here rather than at every call site.
 */
type FastifyRequestWithMultipart = FastifyRequest & {
  file?: () => Promise<{
    filename: string;
    mimetype: string;
    toBuffer: () => Promise<Buffer>;
  }>;
};

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Register new user' })
  register(
    @Body() dto: RegisterDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.register(dto, resolveIp(xff, ip), userAgent);
  }

  @Public()
  @Post('login')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Login with email and password' })
  async login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const user = (await this.authService.validateUser(
      dto.email,
      dto.password,
      resolveIp(xff, ip),
      userAgent,
    )) as User | null;
    if (!user) {
      throw new UnauthorizedException(
        'The email or password you entered is incorrect. Please check your details and try again.',
      );
    }
    return this.authService.login(user, resolveIp(xff, ip), userAgent);
  }

  @Public()
  @Post('verify-mfa')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Verify MFA code after login' })
  verifyMfa(
    @Body() dto: VerifyMfaDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.verifyMfa(dto.tempToken, dto.code, resolveIp(xff, ip), userAgent);
  }

  @Public()
  @Post('forgot-password')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: 'Request password reset' })
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.forgotPassword(dto.email, resolveIp(xff, ip), userAgent);
  }

  @Public()
  @Post('reset-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Reset password with token' })
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.resetPassword(
      dto.token,
      dto.newPassword,
      resolveIp(xff, ip),
      userAgent,
    );
  }

  @Public()
  @Post('validate-reset-token')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Validate a password reset token without consuming it' })
  validateResetToken(@Body('token') token: string) {
    if (!token) throw new BadRequestException('Token is required');
    return this.authService.validateResetToken(token);
  }

  @Post('change-password')
  @ApiBearerAuth()
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Change password (authenticated)' })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser('sub') userId: string,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.changePassword(
      userId,
      dto.currentPassword,
      dto.newPassword,
      resolveIp(xff, ip),
      userAgent,
    );
  }

  @Public()
  @Post('set-initial-password')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({ summary: 'Set initial password on first login' })
  setInitialPassword(
    @Body() dto: SetInitialPasswordDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.setInitialPassword(
      dto.tempToken,
      dto.newPassword,
      resolveIp(xff, ip),
      userAgent,
    );
  }

  @Public()
  @Post('otp/resend')
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({ summary: 'Resend OTP code' })
  resendOtp(@Body() dto: ResendOtpDto) {
    return this.authService.resendOtp(dto.email);
  }

  @Public()
  @Post('refresh')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Refresh access token' })
  refresh(
    @Body() dto: RefreshTokenDto,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.refreshToken(dto.refreshToken, resolveIp(xff, ip), userAgent);
  }

  @Post('logout')
  @ApiBearerAuth()
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Logout and revoke sessions' })
  logout(
    @CurrentUser('sub') userId: string,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.logout(userId, resolveIp(xff, ip), userAgent);
  }

  @Get('profile')
  @ApiBearerAuth()
  @NoCache() // user-specific endpoint — shared URL-based cache key would leak User A's profile to User B
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Get current user profile' })
  getProfile(@CurrentUser('sub') userId: string) {
    return this.authService.getProfile(userId);
  }

  @Get('login-history')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Get login history for current user' })
  getLoginHistory(
    @CurrentUser('sub') userId: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.authService.getLoginHistory(userId, page, limit);
  }

  @Patch('profile')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Update own profile (self-service)' })
  updateProfile(
    @Body() dto: UpdateSelfDto,
    @CurrentUser('sub') userId: string,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.updateProfile(userId, dto, resolveIp(xff, ip), userAgent);
  }

  @Post('profile/photo')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Upload profile photo (multipart/form-data, field: "file")' })
  async uploadProfilePhoto(
    @CurrentUser('sub') userId: string,
    @Req() req: FastifyRequest,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const file = await (req as FastifyRequestWithMultipart).file?.();
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    const buffer = await file.toBuffer();
    return this.authService.uploadProfilePhoto(
      userId,
      buffer,
      file.filename,
      file.mimetype,
      resolveIp(xff, ip),
      userAgent,
    );
  }

  @Delete('profile/photo')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Roles() // any authenticated user
  @ApiOperation({ summary: 'Delete profile photo' })
  deleteProfilePhoto(
    @CurrentUser('sub') userId: string,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.deleteProfilePhoto(userId, resolveIp(xff, ip), userAgent);
  }

  // --- Entra ID SSO ---

  @Public()
  @Get('entra/login')
  @ApiOperation({ summary: 'Get Entra ID SSO login URL' })
  entraLogin() {
    return this.authService.getEntraLoginUrl();
  }

  @Public()
  @Get('entra/callback')
  @ApiOperation({ summary: 'Entra ID SSO callback' })
  async entraCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Ip() ip: string,
    @Headers('x-forwarded-for') xff?: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    // Validate CSRF state parameter
    if (!state) {
      throw new UnauthorizedException('Missing OAuth state parameter');
    }
    await this.authService.validateEntraState(state);
    return this.authService.handleEntraCallback(code, resolveIp(xff, ip), userAgent);
  }
}
