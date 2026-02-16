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
import { ProvidersService } from './providers.service';
import { CreateProviderDto, UpdateProviderDto } from './dto';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { ApiPaginated } from '@/common/decorators/api-paginated.decorator';
import { ParseUuidPipe } from '@/common/pipes/parse-uuid.pipe';
import { PaginatedResponseDto } from '@/common/dto';
import { Provider } from '@/database/entities';

@ApiTags('Providers')
@ApiBearerAuth()
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Post()
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Create new provider' })
  async create(@Body() dto: CreateProviderDto, @CurrentUser('sub') actorId: string) {
    return this.providersService.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager', 'consultant')
  @ApiOperation({ summary: 'Get all providers (paginated)' })
  @ApiPaginated(Provider)
  async findAll(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Provider>> {
    return this.providersService.findAll(page, limit);
  }

  @Get('active')
  @Roles('admin', 'manager', 'consultant')
  @ApiOperation({ summary: 'Get active providers (paginated)' })
  @ApiPaginated(Provider)
  async findActive(
    @Query('page', new ParseIntPipe({ optional: true })) page = 1,
    @Query('limit', new ParseIntPipe({ optional: true })) limit = 20,
  ): Promise<PaginatedResponseDto<Provider>> {
    return this.providersService.findActive(page, limit);
  }

  @Get('user/:userId')
  @Roles('admin', 'manager', 'consultant')
  @ApiOperation({ summary: 'Get provider by user ID' })
  async findByUser(@Param('userId', ParseUuidPipe) userId: string) {
    return this.providersService.findByUserId(userId);
  }

  @Get(':id')
  @Roles('admin', 'manager', 'consultant')
  @ApiOperation({ summary: 'Get provider by ID' })
  async findById(@Param('id', ParseUuidPipe) id: string) {
    return this.providersService.findById(id);
  }

  @Patch(':id')
  @Roles('admin', 'manager')
  @ApiOperation({ summary: 'Update provider' })
  async update(
    @Param('id', ParseUuidPipe) id: string,
    @Body() dto: UpdateProviderDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.providersService.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Soft delete provider' })
  async remove(@Param('id', ParseUuidPipe) id: string, @CurrentUser('sub') actorId: string) {
    await this.providersService.softDelete(id, actorId);
    return { message: 'Provider deleted successfully' };
  }
}
