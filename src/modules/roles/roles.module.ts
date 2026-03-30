import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Role, RolePermission, User } from '@/database/entities';
import { RolesController } from './roles.controller';
import { RolesService } from './roles.service';
import { AuditModule } from '../audit/audit.module';

/**
 * @Global() makes RolesService available in all module contexts without
 * explicit imports. Required because PermissionGuard (APP_GUARD) depends on
 * RolesService and is instantiated in every module context that has controllers.
 * Without @Global(), modules like AuditModule would fail DI resolution since
 * they cannot import RolesModule (circular: RolesModule → AuditModule).
 */
@Global()
@Module({
  imports: [TypeOrmModule.forFeature([Role, RolePermission, User]), AuditModule],
  controllers: [RolesController],
  providers: [RolesService],
  exports: [RolesService],
})
export class RolesModule {}
