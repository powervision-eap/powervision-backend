import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { CustomFieldsService } from './custom-fields.service';
import { CreateCustomFieldDto, UpdateCustomFieldDto } from './dto';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { ParseUuidPipe } from '@/common/pipes';

@ApiTags('Custom Fields')
@ApiBearerAuth()
@Controller('custom-fields')
export class CustomFieldsController {
  constructor(private readonly service: CustomFieldsService) {}

  /**
   * Returns field definitions for a given account and form target.
   * Merges global + account-specific definitions.
   * Any authenticated user can fetch (used by forms).
   */
  @Get()
  @ApiOperation({ summary: 'Get custom field definitions for an account' })
  @ApiQuery({ name: 'accountId', required: true, type: String })
  @ApiQuery({ name: 'formTarget', required: false, type: String, description: 'Default: employee' })
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  findByAccount(
    @Query('accountId', ParseUuidPipe) accountId: string,
    @Query('formTarget') formTarget = 'employee',
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.service.findByAccountAndTarget(accountId, formTarget, includeInactive === 'true');
  }

  /**
   * Returns usage counts for fields and options.
   * Must be declared before :id routes.
   */
  @Get('usage')
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get usage counts for custom fields and options' })
  @ApiQuery({ name: 'accountId', required: true, type: String })
  @ApiQuery({ name: 'formTarget', required: false, type: String })
  getUsage(
    @Query('accountId', ParseUuidPipe) accountId: string,
    @Query('formTarget') formTarget = 'employee',
  ) {
    return this.service.getUsageCounts(accountId, formTarget);
  }

  @Post()
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create a custom field definition' })
  create(@Body() dto: CreateCustomFieldDto, @CurrentUser('sub') actorId: string) {
    return this.service.create(dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update a custom field definition' })
  update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateCustomFieldDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.update(id, dto, actorId);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Delete a custom field definition (non-system only)' })
  remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.service.softDelete(id, actorId);
  }
}
