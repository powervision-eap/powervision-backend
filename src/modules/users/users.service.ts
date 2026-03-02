import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User } from '@/database/entities';
import { CreateUserDto, UpdateUserDto, ListUsersDto } from './dto';
import { AuditService } from '../audit/audit.service';
import { AzureEmailService } from '@/integrations/azure-email/azure-email.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditService: AuditService,
    private readonly azureEmailService: AzureEmailService,
  ) {}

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
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
      delete updateData.password;
    }
    // Always store email lowercase regardless of call origin (HTTP or direct service call)
    if (updateData.email && typeof updateData.email === 'string') {
      updateData.email = updateData.email.toLowerCase().trim();
    }

    Object.assign(user, updateData, { updatedBy: actorId });
    const updated = await this.userRepository.save(user);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'user',
      entityId: id,
      actorId,
      oldValue: oldUser,
      newValue: updated,
    });

    return updated;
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
