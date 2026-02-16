import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategorySet } from '@/database/entities';
import { CategorySetsController } from './category-sets.controller';
import { CategorySetsService } from './category-sets.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([CategorySet]), AuditModule],
  controllers: [CategorySetsController],
  providers: [CategorySetsService],
  exports: [CategorySetsService],
})
export class CategorySetsModule {}
