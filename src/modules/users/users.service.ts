import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User, Role } from '@/database/entities';
import { CreateUserDto, UpdateUserDto, ListUsersDto } from './dto';
import {
  STRONG_PASSWORD_REGEX,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
} from '@/common/validators';
import { AuditService } from '../audit/audit.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    private readonly auditService: AuditService,
    private readonly azureEmailService: AzureEmailService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * Invalidate user-related GET cache entries after any mutation.
   * The global CacheInterceptor caches GET responses for 5 minutes using the
   * request URL as the key. After a PATCH/DELETE, stale list and detail entries
   * must be cleared so the next GET returns fresh data.
   *
   * Users list keys vary by query params (page, search, status, role), so we
   * use reset() to clear the full cache rather than enumerate all variants.
   * This is safe because user mutations are infrequent admin operations and
   * other caches (roles, settings) are small and inexpensive to repopulate.
   */
  private async invalidateUserCache(userId?: string): Promise<void> {
    try {
      const tasks: Promise<unknown>[] = [];
      if (userId) {
        // Clear the individual user GET cache entry (/users/:id)
        tasks.push(this.cacheManager.del(`/users/${userId}`));
      }
      // Clear ALL cache entries so paginated/filtered list variants are also
      // invalidated. User mutations are infrequent admin operations so the
      // performance cost of a full cache flush is negligible.
      tasks.push(this.cacheManager.clear());
      await Promise.all(tasks);
    } catch {
      // Cache invalidation is non-critical — the data is already in the DB
    }
  }

  /**
   * Validate that the given user has adminAccess flag set.
   * This service-layer check provides defense-in-depth alongside guard-level
   * adminAccess validation — ensures non-admin users cannot bypass guards
   * to modify sensitive user data.
   */
  async validateAdminAccess(userId: string): Promise<void> {
    const user = await this.userRepository.findOne({
      where: { id: userId, deletedAt: IsNull() },
      relations: ['roleEntity'],
    });

    if (!user) {
      throw new NotFoundException(`User ${userId} not found`);
    }

    // Check adminAccess on the roleEntity (source of truth for RBAC)
    const hasAdminAccess = user.roleEntity?.adminAccess ?? false;

    if (!hasAdminAccess) {
      throw new ForbiddenException('Admin access required for this operation');
    }
  }

  async create(dto: CreateUserDto, actorId: string | null): Promise<User> {
    // isProvider and isHrPoc are mutually exclusive — a user can only be one type
    if (dto.isProvider && dto.isHrPoc) {
      throw new BadRequestException(
        'A user cannot be both a Provider and an HR POC simultaneously',
      );
    }

    const normalizedEmail = dto.email?.toLowerCase().trim();
    const existing = await this.userRepository
      .createQueryBuilder('user')
      .where('LOWER(user.email) = :email', { email: normalizedEmail })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    // Auto-generate a secure temp password if none provided
    const plainPassword =
      dto.password ||
      crypto
        .randomBytes(12)
        .toString('base64')
        .replace(/[^A-Za-z0-9]/g, '')
        .slice(0, 16) + '@1Aa';
    const passwordHash = await bcrypt.hash(plainPassword, 10);
    const { password: _password, ...userData } = dto;

    // Keep legacy role string in sync with roleId — the DB trigger
    // (user_role_consistency_check) raises if both columns are set but don't
    // match. The role column has DEFAULT 'consultant', so if roleId is
    // provided without an explicit role string the default fires and the
    // trigger rejects the insert. Resolve the name here so both columns agree.
    if (userData.roleId && !userData.role) {
      const roleEntity = await this.roleRepository.findOne({
        where: { id: userData.roleId },
      });
      if (roleEntity) {
        userData.role = roleEntity.name;
      }
    }

    const user = this.userRepository.create({
      ...userData,
      email: normalizedEmail, // always store lowercase — covers direct calls (e.g. Entra SSO)
      passwordHash,
      createdBy: actorId,
    });

    const saved = await this.userRepository.save(user);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'user',
      entityId: saved.id,
      actorId: actorId ?? saved.id,
      newValue: { ...saved, passwordHash: '[REDACTED]' },
    });

    // Send welcome/invite email only when the password was auto-generated.
    // If the admin explicitly provided a password (dto.password is set), they
    // will share it with the user out-of-band — never email an admin-chosen
    // credential in plain text, which would defeat the admin's intent and
    // create a credential-exposure risk.
    if (!dto.password) {
      try {
        await this.azureEmailService.sendEmail({
          to: saved.email,
          subject: 'Your PowerVision Account',
          body: `Welcome to PowerVision! Your account has been created.\n\nEmail: ${saved.email}\nTemporary Password: ${plainPassword}\n\nPlease login and change your password immediately.`,
        });
      } catch {
        // Non-fatal — user is created even if email fails
      }
    }

    // Invalidate the users list cache so the new user appears immediately
    // without waiting for the 5-minute cache TTL to expire.
    void this.invalidateUserCache();

    return saved;
  }

  async findAll(query: ListUsersDto = {}): Promise<{
    data: User[];
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      hasNext: boolean;
      hasPrev: boolean;
      activeCount: number;
      counselorsCount: number;
      adminsCount: number;
    };
  }> {
    const { page = 1, limit = 20, search, status, role, isProvider, isHrPoc, unlinked } = query;
    const skip = (page - 1) * limit;

    const qb = this.userRepository
      .createQueryBuilder('user')
      .leftJoinAndSelect('user.roleEntity', 'roleEntity')
      .where('user.deletedAt IS NULL');

    if (search) {
      qb.andWhere(
        '(LOWER(user.firstName) LIKE :s OR LOWER(user.lastName) LIKE :s OR LOWER(user.email) LIKE :s)',
        { s: `%${search.toLowerCase()}%` },
      );
    }

    if (status === 'active') {
      qb.andWhere('user.isActive = :isActive', { isActive: true }).andWhere(
        '(user.lockedUntil IS NULL OR user.lockedUntil < CURRENT_TIMESTAMP)',
      );
    } else if (status === 'inactive') {
      qb.andWhere('user.isActive = :isActive', { isActive: false });
    } else if (status === 'locked') {
      qb.andWhere('user.lockedUntil > CURRENT_TIMESTAMP');
    }

    if (role) {
      // Match on either the RBAC roleEntity name or legacy role string
      qb.andWhere('(roleEntity.name = :role OR user.role = :role)', { role });
    }

    if (isProvider !== undefined) {
      qb.andWhere('user.isProvider = :isProvider', { isProvider });
    }

    if (isHrPoc !== undefined) {
      qb.andWhere('user.isHrPoc = :isHrPoc', { isHrPoc });
    }

    // Only filter out linked users when explicitly requested;
    // unlinked=false is a no-op (not the inverse filter).
    if (unlinked === true) {
      if (isHrPoc) {
        // For HR POC users: exclude those whose email already exists in account_pocs
        // (meaning they are already a POC on some account)
        qb.andWhere(
          'NOT EXISTS (SELECT 1 FROM account_pocs ap WHERE LOWER(ap.email) = LOWER(user.email) AND ap.deleted_at IS NULL)',
        );
      } else {
        // For provider users: exclude those already linked to a provider record
        qb.andWhere(
          'NOT EXISTS (SELECT 1 FROM providers p WHERE p.user_id = user.id AND p.deleted_at IS NULL)',
        );
      }
    }

    qb.orderBy('user.createdAt', 'DESC');
    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();
    const totalPages = Math.ceil(total / limit);

    // Aggregate counts scoped to all non-deleted users (not affected by current filters)
    const COUNSELOR_ROLES = ['EAPCounseling_Counselor', 'EAPCounseling_Manager'];
    const [activeCount, counselorsCount, adminsCount] = await Promise.all([
      this.userRepository
        .createQueryBuilder('u')
        .where('u.deletedAt IS NULL')
        .andWhere('u.isActive = :a', { a: true })
        .andWhere('(u.lockedUntil IS NULL OR u.lockedUntil < CURRENT_TIMESTAMP)')
        .getCount(),
      this.userRepository
        .createQueryBuilder('u')
        .leftJoin('u.roleEntity', 're')
        .where('u.deletedAt IS NULL')
        .andWhere('(re.name IN (:...cr) OR u.role IN (:...cr))', { cr: COUNSELOR_ROLES })
        .getCount(),
      this.userRepository
        .createQueryBuilder('u')
        .leftJoin('u.roleEntity', 're')
        .where('u.deletedAt IS NULL')
        .andWhere('re.adminAccess = :admin', { admin: true })
        .getCount(),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
        activeCount,
        counselorsCount,
        adminsCount,
      },
    };
  }

  async findById(id: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id, deletedAt: IsNull() } });
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  async findByIdWithSecrets(id: string): Promise<User> {
    const user = await this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .addSelect('user.refreshToken')
      .where('user.id = :id', { id })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .addSelect('user.refreshToken')
      .where('LOWER(user.email) = LOWER(:email)', { email })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
  }

  async update(id: string, dto: UpdateUserDto | Partial<User>, actorId: string): Promise<User> {
    const user = await this.findById(id);

    // isProvider and isHrPoc are mutually exclusive — enforce on update too
    if (dto.isProvider && dto.isHrPoc) {
      throw new BadRequestException(
        'A user cannot be both a Provider and an HR POC simultaneously',
      );
    }

    // Check email uniqueness on update
    if ('email' in dto && dto.email && dto.email.toLowerCase().trim() !== user.email) {
      const existing = await this.userRepository
        .createQueryBuilder('user')
        .where('LOWER(user.email) = :email', { email: dto.email.toLowerCase().trim() })
        .andWhere('user.deletedAt IS NULL')
        .getOne();
      if (existing) {
        throw new ConflictException('A user with this email already exists');
      }
    }

    const oldUser = structuredClone(user);

    const updateData: Record<string, unknown> = { ...dto };
    if ('password' in dto && dto.password) {
      // Defense-in-depth: validate password strength at service layer even
      // though the DTO already validates via @Matches. This catches direct
      // service calls that bypass the HTTP validation pipe.
      const pwd = dto.password;
      if (
        pwd.length < PASSWORD_MIN_LENGTH ||
        pwd.length > PASSWORD_MAX_LENGTH ||
        !STRONG_PASSWORD_REGEX.test(pwd)
      ) {
        throw new BadRequestException(
          `Password must be ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters with uppercase, lowercase, number, and special character (@$!%*?&#)`,
        );
      }
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
      delete updateData.password;
      // Force the user to change the admin-set password on their next login.
      updateData.isFirstLogin = true;
    }
    // Always store email lowercase regardless of call origin (HTTP or direct service call)
    if (updateData.email && typeof updateData.email === 'string') {
      updateData.email = updateData.email.toLowerCase().trim();
    }

    // When the caller sends a `role` name string (e.g. 'Super_Admin') without
    // an explicit `roleId`, look up the matching Role entity and set roleId so
    // the RBAC system stays consistent. Without this, only the legacy role string
    // is updated and the user's actual module permissions never change.
    if (updateData.role && typeof updateData.role === 'string' && !updateData.roleId) {
      const roleEntity = await this.roleRepository.findOne({
        where: { name: updateData.role },
      });
      if (roleEntity) {
        updateData.roleId = roleEntity.id;
      }
    }

    Object.assign(user, updateData, { updatedBy: actorId });
    await this.userRepository.save(user);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'user',
      entityId: id,
      actorId,
      oldValue: oldUser,
      newValue: { ...updateData, passwordHash: updateData.passwordHash ? '[REDACTED]' : undefined },
    });

    // Invalidate cached GET /users and GET /users/:id responses so the next
    // list/detail fetch returns the freshly-saved data (not 5-min stale cache).
    void this.invalidateUserCache(id);

    // Re-fetch with roleEntity relation so the HTTP response always includes
    // the full role data — without this, the frontend would lose roleEntity
    // after an inline edit (TypeORM save() doesn't reload relations).
    const refreshed = await this.userRepository.findOne({
      where: { id, deletedAt: IsNull() },
      relations: ['roleEntity'],
    });
    return refreshed!;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const user = await this.findById(id);
    await this.userRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'user',
      entityId: id,
      actorId,
      oldValue: user,
    });

    void this.invalidateUserCache(id);
  }

  async unlock(id: string, actorId: string): Promise<User> {
    const user = await this.findById(id);

    const oldValue = {
      lockedUntil: user.lockedUntil,
      failedLoginAttempts: user.failedLoginAttempts,
    };

    user.lockedUntil = null;
    user.failedLoginAttempts = 0;
    const updated = await this.userRepository.save(user);

    await this.auditService.log({
      action: 'USER_UNLOCKED',
      entityType: 'user',
      entityId: id,
      actorId,
      oldValue,
      newValue: { lockedUntil: null, failedLoginAttempts: 0 },
    });

    void this.invalidateUserCache(id);
    return updated;
  }

  async updateRefreshToken(userId: string, token: string | null): Promise<void> {
    await this.userRepository.update(userId, { refreshToken: token });
  }

  async incrementFailedLogin(userId: string): Promise<void> {
    const user = await this.findById(userId);
    user.failedLoginAttempts++;

    if (user.failedLoginAttempts >= 5) {
      user.lockedUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min

      // Send lockout notification email (non-fatal)
      try {
        await this.azureEmailService.sendEmail({
          to: user.email,
          subject: 'Your PowerVision Account Has Been Locked',
          body: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Account Locked</title>
  <style>
    body { margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; background-color: #F5F5F5; }
    .email-wrapper { width: 100%; background-color: #F5F5F5; padding: 40px 0; }
    .email-content { max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
    .header { background-color: #1B7B3D; padding: 32px 40px; text-align: center; }
    .logo-text { color: #ffffff; font-size: 28px; font-weight: 700; margin: 0; letter-spacing: -0.5px; }
    .body-content { padding: 40px; color: #262626; }
    .greeting { font-size: 20px; font-weight: 600; margin: 0 0 16px 0; color: #262626; }
    .message { font-size: 15px; line-height: 24px; margin: 0 0 16px 0; color: #525252; }
    .unlock-notice { background-color: #FFF7ED; border-left: 4px solid #F59E0B; padding: 16px; margin: 24px 0; border-radius: 4px; }
    .unlock-notice p { margin: 0; font-size: 14px; color: #92400E; }
    .security-notice { font-size: 13px; color: #525252; line-height: 20px; margin: 24px 0 0 0; padding-top: 24px; border-top: 1px solid #E5E7EB; }
    .footer { background-color: #FAFAFA; padding: 24px 40px; text-align: center; border-top: 1px solid #E5E7EB; }
    .footer p { margin: 0; font-size: 12px; color: #525252; line-height: 18px; }
    @media only screen and (max-width: 600px) {
      .email-content { margin: 0 16px; }
      .header, .body-content, .footer { padding: 24px 20px; }
    }
  </style>
</head>
<body>
  <table class="email-wrapper" cellpadding="0" cellspacing="0" border="0" width="100%">
    <tr>
      <td align="center">
        <table class="email-content" cellpadding="0" cellspacing="0" border="0" width="600">
          <!-- External Email Warning Banner -->
          <tr>
            <td style="background-color: #FEF3CD; padding: 12px 40px; text-align: center; border-bottom: 2px solid #FFC107;">
              <p style="margin: 0; font-size: 12px; color: #856404; font-weight: 600;">
                ⚠️ EXTERNAL EMAIL: Do not click any links or open any attachments unless you trust the sender and know the content is safe.
              </p>
            </td>
          </tr>
          <!-- Header -->
          <tr>
            <td class="header">
              <h1 class="logo-text">PowerVision EAP</h1>
            </td>
          </tr>
          <!-- Body Content -->
          <tr>
            <td class="body-content">
              <h2 class="greeting">Account Temporarily Locked</h2>
              <p class="message">
                Your PowerVision account has been temporarily locked due to <strong>5 consecutive failed login attempts</strong>.
              </p>
              <div class="unlock-notice">
                <p><strong>⏱ Your account will automatically unlock in 15 minutes.</strong> If you need immediate access, please contact your system administrator.</p>
              </div>
              <p class="message">
                You can also reset your password to regain immediate access to your account.
              </p>
              <p class="security-notice">
                <strong>🔒 Security Notice</strong><br>
                If this was not you, your account credentials may have been compromised. Please contact support immediately at <a href="mailto:support@powervisioneap.com" style="color: #1B7B3D;">support@powervisioneap.com</a> to secure your account.
              </p>
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td class="footer">
              <p>
                © 2025 PowerVision Employee Assistance Program<br>
                This is an automated message, please do not reply to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`,
          isHtml: true,
        });
      } catch {
        // Non-fatal
      }

      await this.userRepository.save(user);

      // PV-LOG-001-006: Audit log all lockout events
      await this.auditService.log({
        action: 'ACCOUNT_LOCKED',
        entityType: 'user',
        entityId: userId,
        actorId: userId,
        newValue: {
          failedLoginAttempts: user.failedLoginAttempts,
          lockedUntil: user.lockedUntil,
        },
      });

      return;
    }

    await this.userRepository.save(user);
  }
}
