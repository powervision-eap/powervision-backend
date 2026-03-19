import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Role, RolePermission, User } from '@/database/entities';
import {
  LegacyAccessLevel,
  PermissionAction,
  flagsToLegacyLevel,
  legacyLevelToFlags,
} from '@/database/entities/role-permission.entity';
import { AuditService } from '../audit/audit.service';
import { CreateRoleDto, UpdateRoleDto, SetPermissionsDto } from './dto';

@Injectable()
export class RolesService {
  // TODO (POW-209): Migrate to CACHE_MANAGER (Redis) for cross-pod consistency
  // when scaling beyond 1 replica. Current in-process Map means each pod has its
  // own cache, creating a stale window of up to CACHE_TTL after permission changes.
  private permissionCache = new Map<string, { data: RolePermission[]; expiresAt: number }>();
  private readonly CACHE_TTL = 30 * 1000; // 30 seconds — short TTL to reduce stale window in multi-pod

  /** Cache key used by the global CacheInterceptor for GET /roles */
  private readonly ROLES_LIST_CACHE_KEY = '/roles';

  constructor(
    @InjectRepository(Role)
    private readonly roleRepository: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly permissionRepository: Repository<RolePermission>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Invalidate one or more HTTP cache keys produced by the global CacheInterceptor.
   * Called after mutations so the next GET returns fresh data from the DB.
   * Non-critical — failures are swallowed to avoid masking the primary operation.
   */
  private async invalidateCache(...keys: string[]): Promise<void> {
    try {
      await Promise.all(keys.map((k) => this.cacheManager.del(k)));
    } catch {
      // Cache invalidation failure is non-critical; log is sufficient
    }
  }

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
    if (!role) throw new NotFoundException(`Role ${id} not found`);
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
    if (existing) throw new ConflictException(`Role "${dto.name}" already exists`);

    const role = this.roleRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.roleRepository.save(role);

    // Invalidate the cached roles list so the new role is immediately visible
    await this.invalidateCache(this.ROLES_LIST_CACHE_KEY);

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

    // Invalidate permission cache for this role and the HTTP response caches
    this.permissionCache.delete(id);
    await this.invalidateCache(this.ROLES_LIST_CACHE_KEY, `/roles/${id}`);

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
    if (role.isSystem) throw new BadRequestException('Cannot delete a system role');

    await this.roleRepository.softDelete(id);

    // Invalidate the cached roles list so the deleted role is no longer shown
    await this.invalidateCache(this.ROLES_LIST_CACHE_KEY, `/roles/${id}`);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'role',
      entityId: id,
      actorId,
      oldValue: role,
    });
  }

  /**
   * Get the count of users assigned to a role.
   * Used to warn admins before deleting a role.
   */
  async getUserCount(roleId: string): Promise<number> {
    await this.findById(roleId); // ensure role exists
    return this.userRepository.count({ where: { roleId } });
  }

  /**
   * Replace ALL permissions for a role in one atomic operation.
   * Modules not listed default to 'none'.
   * Accepts legacy access levels from UI and converts them to CRUD flags.
   *
   * Uses a DB transaction to guarantee atomicity: if save or permissionsVersion
   * update fails, the delete is also rolled back — preventing partial state.
   */
  async setPermissions(
    roleId: string,
    dto: SetPermissionsDto,
    actorId: string,
  ): Promise<Array<RolePermission & { accessLevel: LegacyAccessLevel }>> {
    await this.findById(roleId); // ensure role exists

    let saved: RolePermission[] = [];

    // Atomic replace: delete + save permissions + bump permissionsVersion in one transaction
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(RolePermission, { roleId });

      const permissions = dto.permissions.map((p) => {
        // Use independent flags when any are explicitly provided (UAT #9).
        // Fall back to legacyLevelToFlags only when no flag field is present
        // (backward compat for callers that still send accessLevel only).
        const flagsExplicit =
          p.canNavigate !== undefined ||
          p.canRead !== undefined ||
          p.canCreate !== undefined ||
          p.canUpdate !== undefined ||
          p.canDelete !== undefined;

        const flags = flagsExplicit
          ? {
              canNavigate: p.canNavigate ?? false,
              canRead: p.canRead ?? false,
              canCreate: p.canCreate ?? false,
              canUpdate: p.canUpdate ?? false,
              canDelete: p.canDelete ?? false,
            }
          : legacyLevelToFlags(p.accessLevel ?? 'none');

        return manager.create(RolePermission, {
          roleId,
          module: p.module,
          isRestricted: p.isRestricted ?? false,
          ...flags,
        });
      });
      saved = await manager.save(RolePermission, permissions);

      // Update role's permissionsVersion timestamp atomically with permission changes
      await manager.update(Role, roleId, {
        permissionsVersion: new Date(),
      });
    });

    // Invalidate permission cache and HTTP response caches — outside the transaction
    // since these are non-critical (failures are swallowed, not rolled back)
    this.permissionCache.delete(roleId);
    await this.invalidateCache(
      this.ROLES_LIST_CACHE_KEY,
      `/roles/${roleId}`,
      `/roles/${roleId}/permissions`,
    );

    // Best-effort audit log — intentionally outside the transaction.
    // A failure here does NOT roll back the permission changes; the write is
    // considered non-critical. If the audit log must be guaranteed, move this
    // call inside the transaction above.
    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'role_permissions',
      entityId: roleId,
      actorId,
      newValue: saved,
    });

    // Return permissions with computed accessLevel for frontend compatibility (GAP-13)
    return this.getPermissions(roleId);
  }

  /**
   * Get all permissions for a role.
   * Returns permissions with computed accessLevel for backward compatibility with UI.
   */
  async getPermissions(
    roleId: string,
  ): Promise<Array<RolePermission & { accessLevel: LegacyAccessLevel }>> {
    await this.findById(roleId);
    const permissions = await this.permissionRepository.find({
      where: { roleId },
      order: { module: 'ASC' },
    });

    // Add computed accessLevel property for backward compatibility with frontend
    return permissions.map((p) => ({
      ...p,
      accessLevel: flagsToLegacyLevel(p),
    }));
  }

  /**
   * Check if a role can perform a specific action on a module.
   * Uses in-memory cache to reduce DB queries.
   * @param roleId - Role UUID
   * @param module - Module key (e.g., 'scheduler_portal')
   * @param action - Permission action: 'navigate' | 'read' | 'create' | 'update' | 'delete'
   * @param ownerId - Optional: if checking restricted access, pass resource owner ID
   * @param userId - Optional: if checking restricted access, pass current user ID
   * @returns true if the role has the required permission
   */
  async can(
    roleId: string,
    module: string,
    action: PermissionAction,
    ownerId?: string,
    userId?: string,
  ): Promise<boolean> {
    // Check cache with TTL
    const cached = this.permissionCache.get(roleId);
    let permissions: RolePermission[];

    if (cached && cached.expiresAt > Date.now()) {
      permissions = cached.data;
    } else {
      // Cache miss or expired — load from DB
      // TypeORM find() always returns an array (never null/undefined)
      permissions = await this.permissionRepository.find({ where: { roleId } });
      this.permissionCache.set(roleId, {
        data: permissions,
        expiresAt: Date.now() + this.CACHE_TTL,
      });
    }

    const permission = permissions.find((p) => p.module === module);
    if (!permission) return false;

    // Check the specific action flag
    let hasAccess = false;
    switch (action) {
      case 'navigate':
        hasAccess = permission.canNavigate;
        break;
      case 'read':
        hasAccess = permission.canRead;
        break;
      case 'create':
        hasAccess = permission.canCreate;
        break;
      case 'update':
        hasAccess = permission.canUpdate;
        break;
      case 'delete':
        hasAccess = permission.canDelete;
        break;
    }

    if (!hasAccess) return false;

    // If permission is restricted to own records, verify ownership
    if (permission.isRestricted && ownerId && userId) {
      return ownerId === userId;
    }

    return true;
  }

  /**
   * Check if a module has restricted scope (own records only) for this role.
   * Uses in-memory cache to reduce DB queries.
   * @param roleId - Role UUID
   * @param module - Module key
   * @returns true if the permission is restricted to own records
   */
  async isRestricted(roleId: string, module: string): Promise<boolean> {
    // Check cache with TTL
    const cached = this.permissionCache.get(roleId);
    let permissions: RolePermission[];

    if (cached && cached.expiresAt > Date.now()) {
      permissions = cached.data;
    } else {
      // Cache miss or expired — load from DB
      // TypeORM find() always returns an array (never null/undefined)
      permissions = await this.permissionRepository.find({ where: { roleId } });
      this.permissionCache.set(roleId, {
        data: permissions,
        expiresAt: Date.now() + this.CACHE_TTL,
      });
    }

    const permission = permissions.find((p) => p.module === module);
    return permission?.isRestricted ?? false;
  }

  /**
   * Assign a role to a user with atomic validation.
   * Updates both roleId AND syncs role string to match roleEntity.name to prevent data inconsistencies.
   *
   * @param userId - User UUID
   * @param roleId - Role UUID to assign
   * @param actorId - ID of the user performing the assignment
   * @throws NotFoundException if user or role doesn't exist
   * @returns Updated user with role assignment
   */
  async assignRoleToUser(userId: string, roleId: string, actorId: string): Promise<User> {
    // Verify role exists
    const role = await this.findById(roleId);

    // Verify user exists
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException(`User ${userId} not found`);

    const oldValue = { roleId: user.roleId, role: user.role };

    // Atomic update: set both roleId and role string to maintain consistency
    await this.userRepository.update(userId, {
      roleId: role.id,
      role: role.name,
    });

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'user',
      entityId: userId,
      actorId,
      oldValue,
      newValue: { roleId: role.id, role: role.name },
    });

    // Return updated user
    const updatedUser = await this.userRepository.findOne({
      where: { id: userId },
      relations: ['roleEntity'],
    });

    if (!updatedUser) {
      throw new NotFoundException(`User ${userId} not found after update`);
    }

    return updatedUser;
  }
}
