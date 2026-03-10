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

    // Send welcome/invite email (non-fatal)
    try {
      await this.azureEmailService.sendEmail({
        to: saved.email,
        subject: 'Your PowerVision Account',
        body: `Welcome to PowerVision! Your account has been created.\n\nEmail: ${saved.email}\nTemporary Password: ${plainPassword}\n\nPlease login and change your password immediately.`,
      });
    } catch {
      // Non-fatal — user is created even if email fails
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
    };
  }> {
    const { page = 1, limit = 20, search, status, role } = query;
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

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();
    const totalPages = Math.ceil(total / limit);
    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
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
          subject: 'PowerVision Account Locked',
          body: `Your account has been locked due to 5 consecutive failed login attempts.\n\nYour account will automatically unlock after 15 minutes, or you can contact your administrator to unlock it immediately.\n\nIf this was not you, please contact support.`,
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
