import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { HotlineService } from './hotline.service';
import {
  CreateHotlineLogDto,
  UpdateHotlineLogDto,
  QuickRegisterDto,
  BookSessionDto,
  LinkCaseDto,
} from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { HotlineLog } from '@/database/entities';

@ApiTags('Hotline')
@ApiBearerAuth()
@Controller('hotline')
export class HotlineController {
  constructor(private readonly hotlineService: HotlineService) {}

  @Post()
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Create hotline call log' })
  async create(@Body() dto: CreateHotlineLogDto, @CurrentUser('sub') actorId: string) {
    return this.hotlineService.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Get all hotline logs (paginated)' })
  @ApiPaginated(HotlineLog)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    return this.hotlineService.findAll(page, limit);
  }

  @Get('lookup-employee')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Search employees by name, ID, or company code' })
  async lookupEmployee(@Query('search') search: string) {
    return this.hotlineService.lookupEmployee(search);
  }

  @Get('late-logs')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Get late log entries (exception report)' })
  @ApiPaginated(HotlineLog)
  async getLateLogs(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    return this.hotlineService.getLateLogs(page, limit);
  }

  @Get('call-history/:employeeId')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Get call history for an employee' })
  @ApiPaginated(HotlineLog)
  async getCallHistory(
    @Param('employeeId', ParseUuidPipe) employeeId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    return this.hotlineService.getCallHistory(employeeId, page, limit);
  }

  @Get('account/:accountId')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Get hotline logs by account (paginated)' })
  @ApiPaginated(HotlineLog)
  async findByAccount(
    @Param('accountId', ParseUuidPipe) accountId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<HotlineLog>> {
    return this.hotlineService.findByAccountId(accountId, page, limit);
  }

  @Get(':id')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Get hotline log by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.hotlineService.findById(id);
  }

  @Post(':id/quick-register')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Quick-register a new employee during a hotline call' })
  async quickRegister(@Body() dto: QuickRegisterDto, @CurrentUser('sub') actorId: string) {
    return this.hotlineService.quickRegister(dto, actorId);
  }

  @Post(':id/link-case')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Link hotline log to an existing case' })
  async linkCase(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: LinkCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.hotlineService.linkCase(id, dto.caseId, actorId);
  }

  @Post(':id/book-session')
  @Roles('admin', 'manager', 'hotline')
  @ApiOperation({ summary: 'Book a session from a hotline call' })
  async bookSession(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: BookSessionDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.hotlineService.bookSession(id, dto, actorId);
  }

  @Patch(':id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update hotline log' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateHotlineLogDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.hotlineService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Soft delete hotline log' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.hotlineService.softDelete(id, actorId);
    return { message: 'Hotline log deleted successfully' };
  }
}
