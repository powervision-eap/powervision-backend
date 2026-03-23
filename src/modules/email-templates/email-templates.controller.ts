import { Controller, Get, Post, Patch, Delete, Body, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsObject, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { CurrentUser, RequirePermission } from '@/common/decorators';
import { EmailTemplatesService } from './email-templates.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';

class PreviewTemplateDto {
  @ApiProperty({ description: 'Key-value map of template variables', required: false })
  @IsOptional()
  @IsObject()
  variables?: Record<string, string>;
}

@ApiTags('Email Templates')
@Controller('email-templates')
@ApiBearerAuth()
export class EmailTemplatesController {
  constructor(private readonly emailTemplatesService: EmailTemplatesService) {}

  // Email templates are system content, not user/role entities.
  // Gated on settings_management to prevent roles with user_role_security access
  // (e.g. future HR admin roles) from inadvertently inheriting template CRUD.
  @Get()
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'List all email templates' })
  findAll() {
    return this.emailTemplatesService.findAll();
  }

  @Get(':id')
  @RequirePermission('settings_management', 'read')
  @ApiOperation({ summary: 'Get email template by ID' })
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.emailTemplatesService.findById(id);
  }

  @Post()
  @RequirePermission('settings_management', 'create')
  @ApiOperation({ summary: 'Create email template' })
  create(@Body() dto: CreateEmailTemplateDto, @CurrentUser('sub') actorId: string) {
    return this.emailTemplatesService.create(dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('settings_management', 'update')
  @ApiOperation({ summary: 'Update email template' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmailTemplateDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.emailTemplatesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @RequirePermission('settings_management', 'delete')
  @ApiOperation({ summary: 'Delete email template' })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.emailTemplatesService.remove(id, actorId);
  }

  @Post(':id/preview')
  @RequirePermission('settings_management', 'read')
  @ApiOperation({
    summary:
      'Render template HTML with sample variables (includes header/footer and account branding)',
  })
  async preview(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PreviewTemplateDto) {
    const template = await this.emailTemplatesService.findById(id);
    const html = await this.emailTemplatesService.renderFullTemplate(template, dto.variables ?? {});
    return { data: { html } };
  }
}
