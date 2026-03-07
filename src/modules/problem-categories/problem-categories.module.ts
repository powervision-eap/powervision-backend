import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProblemCategory, ProblemSubcategory } from '@/database/entities';
import { ProblemCategoriesController } from './problem-categories.controller';
import { ProblemCategoriesService } from './problem-categories.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([ProblemCategory, ProblemSubcategory]), AuditModule],
  controllers: [ProblemCategoriesController],
  providers: [ProblemCategoriesService],
  exports: [ProblemCategoriesService],
})
export class ProblemCategoriesModule {}
