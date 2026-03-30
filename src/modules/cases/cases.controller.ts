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
import { CasesService } from './cases.service';
import { CreateCaseDto, UpdateCaseDto, CreateCaseNoteDto, UpdateCaseNoteDto } from './dto';
import { RequirePermission } from '@/common/decorators/require-permission.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { Case } from '@/database/entities';

@ApiTags('Cases')
@ApiBearerAuth()
@Controller('cases')
export class CasesController {
  constructor(private readonly casesService: CasesService) {}

  @Post()
  @RequirePermission('session_log', 'create')
  @ApiOperation({ summary: 'Create new case (auto-generates case number)' })
  async create(@Body() dto: CreateCaseDto, @CurrentUser('sub') actorId: string) {
    return this.casesService.create(dto, actorId);
  }

  /**
   * Any authenticated user — case list is used as a lookup dropdown on
   * scheduling/new and other cross-module pages.
   * No @RequirePermission — follows reference-data pattern.
   */
  @Get()
  @ApiOperation({ summary: 'Get all cases (paginated)' })
  @ApiPaginated(Case)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Case>> {
    return this.casesService.findAll(page, limit);
  }

  /**
   * Any authenticated user — used by account detail page to show case
   * summary alongside contracts and POCs.
   */
  @Get('account/:accountId')
  @ApiOperation({ summary: 'Get cases by account (paginated)' })
  @ApiPaginated(Case)
  async findByAccount(
    @Param('accountId', ParseUuidPipe) accountId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Case>> {
    return this.casesService.findByAccountId(accountId, page, limit);
  }

  /**
   * Any authenticated user — used by employee detail page to show case
   * history tab.
   */
  @Get('employee/:employeeId')
  @ApiOperation({ summary: 'Get cases by employee (paginated)' })
  @ApiPaginated(Case)
  async findByEmployee(
    @Param('employeeId', ParseUuidPipe) employeeId: string,
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Case>> {
    return this.casesService.findByEmployeeId(employeeId, page, limit);
  }

  @Get(':id')
  @RequirePermission('session_log', 'read')
  @ApiOperation({ summary: 'Get case by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.casesService.findById(id);
  }

  @Get(':id/notes')
  @RequirePermission('session_log', 'read')
  @ApiOperation({ summary: 'Get case notes' })
  async getNotes(@Param('id', ParseUuidPipe) id: string) {
    return this.casesService.getNotes(id);
  }

  @Post(':id/notes')
  @RequirePermission('session_log', 'create')
  @ApiOperation({ summary: 'Add a case note (counselor only)' })
  async addNote(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: CreateCaseNoteDto,
    @CurrentUser('sub') actorId: string,
    @CurrentUser() user: { sub: string; providerId?: string },
  ) {
    return this.casesService.addNote(id, user.providerId || actorId, dto, actorId);
  }

  @Patch(':id/notes/:noteId')
  @RequirePermission('session_log', 'update')
  @ApiOperation({ summary: 'Edit own case note (counselor only)' })
  async updateNote(
    @Param('id', ParseUuidPipe) id: string,
    @Param('noteId', ParseUuidPipe) noteId: string,
    @Body() dto: UpdateCaseNoteDto,
    @CurrentUser('sub') actorId: string,
    @CurrentUser() user: { sub: string; providerId?: string },
  ) {
    return this.casesService.updateNote(id, noteId, user.providerId || actorId, dto, actorId);
  }

  @Patch(':id')
  @RequirePermission('session_log', 'update')
  @ApiOperation({ summary: 'Update case' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateCaseDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.casesService.update(id, dto, actorId);
  }

  @Delete(':id')
  @RequirePermission('session_log', 'delete')
  @ApiOperation({ summary: 'Soft delete case' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.casesService.softDelete(id, actorId);
    return { message: 'Case deleted successfully' };
  }
}
