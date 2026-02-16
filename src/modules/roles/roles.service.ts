import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Role, RolePermission } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly permissionRepository: Repository<RolePermission>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(): Promise<Role[]> {
    return this.roleRepository.find({
      relations: ['permissions'],
      order: { name: 'ASC' },
    });
  }

  async findById(id: string): Promise<Role> {
    const role = await this.roleRepository.findOne({
      where: { id },
      relations: ['permissions'],
    });
    if (!role) {
      throw new NotFoundException(`Role ${id} not found`);
    }
    return role;
  }

  async findByName(name: string): Promise<Role | null> {
    return this.roleRepository.findOne({
      where: { name },
      relations: ['permissions'],
    });
  }

  async create(dto: CreateRoleDto, actorId: string): Promise<Role> {
    const existing = await this.roleRepository.findOne({ where: { name: dto.name } });
    if (existing) {
      throw new ConflictException(`Role "${dto.name}" already exists`);
    }

    const role = this.roleRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.roleRepository.save(role);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'role',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(id: string, dto: UpdateRoleDto, actorId: string): Promise<Role> {
    const role = await this.findById(id);

    if (role.isSystem && dto.name && dto.name !== role.name) {
      throw new BadRequestException('Cannot rename a system role');
    }

    const oldValue = { ...role };
    Object.assign(role, dto, { updatedBy: actorId });
    const updated = await this.roleRepository.save(role);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'role',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async remove(id: string, actorId: string): Promise<void> {
    const role = await this.findById(id);

    if (role.isSystem) {
      throw new BadRequestException('Cannot delete a system role');
    }

    await this.roleRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'role',
      entityId: id,
      actorId,
      oldValue: role,
    });
  }

  async setPermissions(
    roleId: string,
    dto: SetPermissionsDto,
    actorId: string,
  ): Promise<RolePermission[]> {
    await this.findById(roleId); // ensure role exists

    // Remove existing permissions
    await this.permissionRepository.delete({ roleId });

    // Create new permissions
    const permissions = dto.permissions.map((p) =>
      this.permissionRepository.create({ roleId, ...p }),
    );
    const saved = await this.permissionRepository.save(permissions);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'role_permissions',
      entityId: roleId,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async getPermissions(roleId: string): Promise<RolePermission[]> {
    await this.findById(roleId);
    return this.permissionRepository.find({ where: { roleId } });
  }

  async hasPermission(
    roleId: string,
    module: string,
    action: 'canCreate' | 'canRead' | 'canUpdate' | 'canDelete',
  ): Promise<boolean> {
    const permission = await this.permissionRepository.findOne({
      where: { roleId, module },
    });
    return permission ? permission[action] : false;
  }
}
