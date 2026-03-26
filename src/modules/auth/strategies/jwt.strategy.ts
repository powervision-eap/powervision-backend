import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '@/modules/users/users.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('app.jwtSecret'),
      algorithms: ['HS256'],
    });
  }

  async validate(payload: {
    sub: string;
    email?: string;
    role?: string;
    roleId?: string;
    adminAccess?: boolean;
    cmsAccess?: boolean;
    mobileAccess?: boolean;
    permissionsVersion?: number;
    jti?: string;
    purpose?: string;
    iat?: number;
    exp?: number;
    [key: string]: unknown;
  }) {
    // Skip user lookup for temp tokens (MFA, password change)
    if (payload.purpose) {
      return payload;
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedException();
    }
    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      roleId: payload.roleId,
      adminAccess: payload.adminAccess || false,
      cmsAccess: payload.cmsAccess || false,
      mobileAccess: payload.mobileAccess || false,
      permissionsVersion: payload.permissionsVersion,
      jti: payload.jti,
    };
  }
}
