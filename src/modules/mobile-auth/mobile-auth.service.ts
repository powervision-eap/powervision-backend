import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { Repository, IsNull, MoreThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { ConfigService } from '@nestjs/config';
import { Employee, Account, Dependent, DataPrivacyConsent, Role } from '@/database/entities';
import { OtpService } from '../otp/otp.service';
import { AuditService } from '../audit/audit.service';
import { MobileRegisterDto, MobileLoginDto, RegisterDependentDto } from './dto';

/**
 * Mobile authentication service — Employee-only auth chain.
 *
 * Architecture decision: Mobile users are stored in the `employees` table,
 * NOT the `users` table. CMS and mobile are separate auth domains:
 * - CMS users → `users` table with password, MFA, role via `user.roleId`
 * - Mobile users → `employees` table with OTP, role via `employee.roleId`
 *
 * Hybrid roles (e.g., Regular_User_Admin with cmsAccess + mobileAccess)
 * require BOTH a User record (for CMS login) and an Employee record
 * (for mobile login). These are linked implicitly by matching email.
 */
@Injectable()
export class MobileAuthService {
  constructor(
    @InjectRepository(Employee)
    private readonly employeeRepository: Repository<Employee>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    @InjectRepository(Dependent)
    private readonly dependentRepository: Repository<Dependent>,
    @InjectRepository(DataPrivacyConsent)
    private readonly consentRepository: Repository<DataPrivacyConsent>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly jwtService: JwtService,
    private readonly otpService: OtpService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: MobileRegisterDto, ipAddress?: string, userAgent?: string) {
    // Validate company code
    const account = await this.accountRepository.findOne({
      where: { companyCode: dto.companyCode, isActive: true, deletedAt: IsNull() },
    });
    if (!account) {
      throw new BadRequestException('Invalid company code');
    }

    // Check for existing employee
    const existing = await this.employeeRepository.findOne({
      where: {
        accountId: account.id,
        employeeNumber: dto.employeeNumber,
        deletedAt: IsNull(),
      },
      relations: ['roleEntity'],
    });

    if (existing && existing.email) {
      throw new ConflictException('Employee already registered');
    }

    // Create or update employee
    const passwordHash = await bcrypt.hash(dto.password, 10);
    let employee: Employee;

    if (existing) {
      // Employee record exists (from bulk import) — link credentials
      existing.email = dto.email.toLowerCase().trim();
      existing.firstName = dto.firstName;
      existing.lastName = dto.lastName;
      existing.phone = dto.phone || null;
      existing.companyCode = dto.companyCode;
      existing.status = 'active';
      employee = await this.employeeRepository.save(existing);
    } else {
      // New self-registration
      employee = this.employeeRepository.create({
        accountId: account.id,
        employeeNumber: dto.employeeNumber,
        firstName: dto.firstName,
        lastName: dto.lastName,
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone || null,
        companyCode: dto.companyCode,
        status: 'active',
        createdBy: 'self-registration',
      });
      employee = await this.employeeRepository.save(employee);
    }

    // Store password hash on a separate field (using a virtual approach — store in the employee record)
    // For mobile auth, we use a convention of storing the hash in employee metadata
    // In practice, this would be a separate mobile_credentials table
    // For now, we'll create a temp JWT that requires OTP verification

    // Generate OTP for verification
    await this.otpService.generate(employee.id, 'login_mfa', dto.email);

    const tempToken = this.jwtService.sign(
      { sub: employee.id, purpose: 'mobile_registration', passwordHash },
      { expiresIn: '10m' },
    );

    await this.auditService.log({
      action: 'MOBILE_REGISTER',
      entityType: 'employee',
      entityId: employee.id,
      actorId: employee.id,
      newValue: { companyCode: dto.companyCode, employeeNumber: dto.employeeNumber },
      ipAddress,
      userAgent,
    });

    return {
      message: 'Verification code sent to your email',
      tempToken,
      employeeId: employee.id,
    };
  }

  async login(dto: MobileLoginDto, ipAddress?: string, userAgent?: string) {
    // Find account by company code
    const account = await this.accountRepository.findOne({
      where: { companyCode: dto.companyCode, isActive: true, deletedAt: IsNull() },
    });
    if (!account) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Find employee
    const employee = await this.employeeRepository.findOne({
      where: {
        accountId: account.id,
        employeeNumber: dto.employeeNumber,
        status: 'active',
        deletedAt: IsNull(),
      },
    });
    if (!employee || !employee.email) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Send OTP for MFA
    await this.otpService.generate(employee.id, 'login_mfa', employee.email);

    const tempToken = this.jwtService.sign(
      { sub: employee.id, purpose: 'mobile_mfa', accountId: account.id },
      { expiresIn: '10m' },
    );

    await this.auditService.log({
      action: 'MOBILE_LOGIN_MFA_REQUIRED',
      entityType: 'employee',
      entityId: employee.id,
      actorId: employee.id,
      ipAddress,
      userAgent,
    });

    return {
      requiresMfa: true,
      tempToken,
    };
  }

  async verifyOtp(tempToken: string, code: string, ipAddress?: string, userAgent?: string) {
    let payload: { sub: string; purpose: string };
    try {
      payload = this.jwtService.verify<{ sub: string; purpose: string }>(tempToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (!['mobile_mfa', 'mobile_registration'].includes(payload.purpose)) {
      throw new UnauthorizedException('Invalid token purpose');
    }

    await this.otpService.verify(payload.sub, code, 'login_mfa');

    const employee = await this.employeeRepository.findOne({
      where: { id: payload.sub, deletedAt: IsNull() },
      relations: ['roleEntity'],
    });
    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    return this.issueTokens(employee, ipAddress, userAgent);
  }

  async refreshToken(refreshToken: string, ipAddress?: string, userAgent?: string) {
    // Narrow try scope to JWT verification only — DB errors and explicit
    // UnauthorizedExceptions must propagate naturally (not swallowed as 401).
    let payload: { sub: string; type: string };
    try {
      payload = this.jwtService.verify<{ sub: string; type: string }>(refreshToken);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'mobile_refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const employee = await this.employeeRepository.findOne({
      where: { id: payload.sub, status: 'active', deletedAt: IsNull() },
      relations: ['roleEntity'],
    });
    if (!employee) {
      throw new UnauthorizedException('Employee not found or inactive');
    }

    return this.issueTokens(employee, ipAddress, userAgent);
  }

  async acceptConsent(
    employeeId: string,
    version: string,
    consentText: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const consent = this.consentRepository.create({
      employeeId,
      version,
      consentText,
      isAccepted: true,
      acceptedAt: new Date(),
      ipAddress,
      createdBy: employeeId,
    });

    const saved = await this.consentRepository.save(consent);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'data_privacy_consent',
      entityId: saved.id,
      actorId: employeeId,
      newValue: { version },
      ipAddress,
      userAgent,
    });

    return saved;
  }

  async getConsent(employeeId: string) {
    return this.consentRepository.find({
      where: { employeeId, deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async registerDependent(employeeId: string, dto: RegisterDependentDto) {
    // Find dependent by registration code
    const dependent = await this.dependentRepository.findOne({
      where: {
        registrationCode: dto.registrationCode,
        registrationCodeExpiresAt: MoreThan(new Date()),
        isActive: true,
        deletedAt: IsNull(),
      },
    });

    if (!dependent) {
      throw new BadRequestException('Invalid or expired registration code');
    }

    if (dependent.employeeId !== employeeId) {
      throw new BadRequestException('Registration code does not belong to this employee');
    }

    // Update dependent info
    dependent.firstName = dto.firstName;
    dependent.lastName = dto.lastName;
    dependent.relationship = dto.relationship;
    dependent.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    dependent.gender = dto.gender || null;
    dependent.registrationCode = null; // Clear used code
    dependent.registrationCodeExpiresAt = null;

    const saved = await this.dependentRepository.save(dependent);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'dependent',
      entityId: saved.id,
      actorId: employeeId,
    });

    return saved;
  }

  private async issueTokens(employee: Employee, ipAddress?: string, userAgent?: string) {
    // Resolve the employee's role. If the employee has an explicit roleId use it;
    // otherwise fall back to the Regular_User role as the default for all client employees.
    const resolvedRole =
      employee.roleEntity ??
      (employee.roleId
        ? await this.roleRepository.findOne({ where: { id: employee.roleId } })
        : null) ??
      (await this.roleRepository.findOne({ where: { name: 'Regular_User' } }));

    const roleName = resolvedRole?.name ?? 'Regular_User';
    const roleId = resolvedRole?.id ?? null;

    const payload = {
      sub: employee.id,
      type: 'mobile',
      role: roleName,
      roleId,
      mobileAccess: resolvedRole?.mobileAccess ?? true,
      adminAccess: resolvedRole?.adminAccess ?? false,
      cmsAccess: resolvedRole?.cmsAccess ?? false,
      jti: randomUUID(),
      permissionsVersion: resolvedRole?.permissionsVersion?.toISOString() ?? null,
      email: employee.email,
      accountId: employee.accountId,
      employeeNumber: employee.employeeNumber,
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: this.configService.get('app.jwtAccessExpiry'),
    });
    const refreshToken = this.jwtService.sign(
      { ...payload, type: 'mobile_refresh' },
      { expiresIn: this.configService.get('app.jwtRefreshExpiry') },
    );

    await this.auditService.log({
      action: 'MOBILE_LOGIN',
      entityType: 'employee',
      entityId: employee.id,
      actorId: employee.id,
      ipAddress,
      userAgent,
    });

    return {
      accessToken,
      refreshToken,
      employee: {
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        email: employee.email,
        employeeNumber: employee.employeeNumber,
        accountId: employee.accountId,
        role: roleName,
      },
    };
  }
}
