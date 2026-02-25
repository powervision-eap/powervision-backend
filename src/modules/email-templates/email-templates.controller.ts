import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { EmailTemplatesService } from './email-templates.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';
import { PermissionGuard } from '@/common/guards';

@ApiTags('Email Templates')
@Controller('email-templates')
@ApiBearerAuth()
@UseGuards(PermissionGuard)
export class EmailTemplatesController {
  constructor(private readonly emailTemplatesService: EmailTemplatesService) {}

  @Get()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'List all email templates' })
  findAll() {
    return this.emailTemplatesService.findAll();
  }

  @Get(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'read')
  @ApiOperation({ summary: 'Get email template by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.emailTemplatesService.findById(id);
  }

  @Post()
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'create')
  @ApiOperation({ summary: 'Create email template' })
  create(@Body() dto: CreateEmailTemplateDto, @CurrentUser('sub') actorId: string) {
    return this.emailTemplatesService.create(dto, actorId);
  }

  @Patch(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'update')
  @ApiOperation({ summary: 'Update email template' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmailTemplateDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.emailTemplatesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('user_role_security', 'delete')
  @ApiOperation({ summary: 'Delete email template' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.emailTemplatesService.remove(id, actorId);
  }
}
