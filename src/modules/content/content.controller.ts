import { Controller, Get, Post, Patch, Delete, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ContentService } from './content.service';
import { CreateFaqDto, UpdateFaqDto } from './dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles, RequirePermission } from '@/common/decorators';
import { Public } from '@/common/decorators/public.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';

@ApiTags('Content')
@ApiBearerAuth()
@Controller('content')
export class ContentController {
  constructor(private readonly contentService: ContentService) {}

  @Get('faqs')
  @Public()
  @ApiOperation({ summary: 'Get all active FAQs' })
  async getFaqs() {
    return this.contentService.getFaqs();
  }

  @Get('faqs/category/:category')
  @Public()
  @ApiOperation({ summary: 'Get FAQs by category' })
  async getFaqsByCategory(@Param('category') category: string) {
    return this.contentService.getFaqsByCategory(category);
  }

  @Post('faqs')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('content_pages', 'update')
  @ApiOperation({ summary: 'Create a FAQ' })
  async createFaq(@Body() dto: CreateFaqDto, @CurrentUser('sub') actorId: string) {
    return this.contentService.createFaq(dto, actorId);
  }

  @Patch('faqs/:id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('content_pages', 'update')
  @ApiOperation({ summary: 'Update a FAQ' })
  async updateFaq(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateFaqDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.contentService.updateFaq(id, dto, actorId);
  }

  @Delete('faqs/:id')
  @Roles('Super_Admin', 'InformationSystems_Admin', 'SystemsMaintenance_Admin')
  @RequirePermission('content_pages', 'update')
  @ApiOperation({ summary: 'Delete a FAQ' })
  async deleteFaq(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    return this.contentService.deleteFaq(id, actorId);
  }

  @Get('eap-scope/:accountId')
  @Roles() // any authenticated user — no role restriction
  @ApiOperation({ summary: 'Get EAP scope info for an account' })
  async getEapScope(@Param('accountId', ParseUuidPipe) accountId: string) {
    return this.contentService.getEapScope(accountId);
  }
}
