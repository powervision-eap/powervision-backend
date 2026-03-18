import { Controller, Get, Post, Param, Body, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Roles, CurrentUser, RequirePermission } from '@/common/decorators';
import { ImportService } from './import.service';
import { IsString, IsUUID, IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateImportJobDto {
  @ApiProperty()
  @IsUUID()
  accountId: string;

  @ApiProperty({ enum: ['employees', 'dependents'] })
  @IsString()
  type: string;

  @ApiProperty()
  @IsString()
  fileName: string;

  @ApiProperty()
  @IsInt()
  @Min(1)
  totalRows: number;
}

@ApiTags('Import')
@Controller('import')
@ApiBearerAuth()
export class ImportController {
  constructor(private readonly importService: ImportService) {}

  @Post('employees')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('employee_bulk_upload', 'create')
  @ApiOperation({ summary: 'Start employee bulk import' })
  createImport(@Body() dto: CreateImportJobDto, @CurrentUser('sub') actorId: string) {
    return this.importService.createJob(
      dto.accountId,
      dto.type,
      dto.fileName,
      null,
      dto.totalRows,
      actorId,
    );
  }

  @Get('jobs')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'List import jobs by account' })
  getJobs(@Param('accountId') accountId: string) {
    return this.importService.findByAccount(accountId);
  }

  @Get('jobs/:id')
  @Roles(
    'Super_Admin',
    'InformationSystems_Admin',
    'SystemsMaintenance_Admin',
    'AccountManagement_Admin',
    'AccountManagement_Manager',
    'AccountManagement_Staff',
    'Regular_User_Admin',
  )
  @RequirePermission('employee_bulk_upload', 'read')
  @ApiOperation({ summary: 'Get import job status' })
  getJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.importService.findById(id);
  }
}
