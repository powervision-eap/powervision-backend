import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuditService } from './audit.service';
import { AuditQueryDto, AuditSortDto } from './dto';
import { Roles, ApiPaginated } from '@/common/decorators';
import { AuditLog } from '@/database/entities';

/**
 * Audit Controller - Read-only access to audit logs
 * Single Responsibility: Audit log retrieval endpoints only
 */
@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Roles('admin', 'super_admin')
  @ApiOperation({ summary: 'Get audit logs (admin only)' })
  @ApiPaginated(AuditLog)
  findAll(@Query() query: AuditQueryDto, @Query() sort: AuditSortDto) {
    return this.auditService.findAll(query, sort);
  }
}
