import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '@/modules/users/users.service';
import { EmployeesService } from '@/modules/employees/employees.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private usersService: UsersService,
    private employeesService: EmployeesService,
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
    permissionsVersion?: string;
    jti?: string;
    purpose?: string;
    type?: string;
    iat?: number;
    exp?: number;
    [key: string]: unknown;
  }) {
    // Skip user lookup for temp tokens (MFA, password change, mobile registration)
    if (payload.purpose) {
      return payload;
    }

    // Mobile token path — verify employee is still active instead of user table lookup.
    // Mobile JWTs carry type='mobile'; the employee sub (UUID) is the primary key.
    if (payload.type === 'mobile') {
      const employee = await this.employeesService.findById(payload.sub);
      if (!employee || employee.status !== 'active') {
        throw new UnauthorizedException();
      }
      return {
        sub: payload.sub,
        email: payload.email,
        role: payload.role,
        roleId: payload.roleId,
        adminAccess: payload.adminAccess ?? false,
        cmsAccess: payload.cmsAccess ?? false,
        mobileAccess: payload.mobileAccess ?? false,
        permissionsVersion: payload.permissionsVersion,
        jti: payload.jti,
      };
    }

    // CMS token path — standard user table lookup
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
