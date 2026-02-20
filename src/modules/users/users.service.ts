import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '@/database/entities';
import { CreateUserDto, UpdateUserDto } from './dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateUserDto, actorId: string | null): Promise<User> {
    const existing = await this.userRepository.findOne({ where: { email: dto.email } });
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const { password: _password, ...userData } = dto;
    const user = this.userRepository.create({
      ...userData,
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

    return saved;
  }

  async findAll(): Promise<User[]> {
    return this.userRepository.find({ where: { deletedAt: IsNull() } });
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
      .where('user.email = :email', { email })
      .andWhere('user.deletedAt IS NULL')
      .getOne();
  }

  async update(id: string, dto: UpdateUserDto | Partial<User>, actorId: string): Promise<User> {
    const user = await this.findById(id);

    const oldUser = structuredClone(user);

    const updateData: Record<string, unknown> = { ...dto };
    if ('password' in dto && dto.password) {
      updateData.passwordHash = await bcrypt.hash(dto.password, 10);
      delete updateData.password;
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
    }

    await this.userRepository.save(user);
  }
}
