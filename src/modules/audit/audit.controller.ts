import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuditService } from './audit.service';
import { AuditQueryDto, AuditLogResponseDto } from './dto';
import { ApiPaginated, RequirePermission } from '@/common/decorators';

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
  @Throttle({ default: { limit: 100, ttl: 60000 } }) // 100 requests/minute
  @RequirePermission('account_audit', 'read')
  @ApiOperation({ summary: 'Get audit logs (admin only)' })
  @ApiPaginated(AuditLogResponseDto)
  findAll(@Query() query: AuditQueryDto) {
    return this.auditService.findAll(query, query);
  }
}
