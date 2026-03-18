import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuditService } from './audit.service';
import { AuditQueryDto, AuditLogResponseDto } from './dto';
import { Roles, ApiPaginated, RequirePermission } from '@/common/decorators';
import { PermissionGuard } from '@/common/guards';

/**
 * Audit Controller - Read-only access to audit logs
 * Single Responsibility: Audit log retrieval endpoints only
 */
@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
@UseGuards(PermissionGuard)
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Throttle({ default: { limit: 100, ttl: 60000 } }) // 100 requests/minute
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'Accounting_Manager',
  )
  @RequirePermission('account_audit', 'read')
  @ApiOperation({ summary: 'Get audit logs (admin only)' })
  @ApiPaginated(AuditLogResponseDto)
  findAll(@Query() query: AuditQueryDto) {
    return this.auditService.findAll(query, query);
  }
}
