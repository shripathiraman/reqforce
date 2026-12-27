import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Template } from './entities/template.entity';
import { TemplatesService } from './templates.service';
import { TemplatesController } from './templates.controller';
import { TemplateInheritanceService } from './template-inheritance.service';
import { TemplateSeedService } from './template-seed.service';

import { LangfuseModule } from '../../../infrastructure/langfuse/langfuse.module';

@Module({
  imports: [TypeOrmModule.forFeature([Template]), LangfuseModule],
  controllers: [TemplatesController],
  providers: [TemplatesService, TemplateInheritanceService, TemplateSeedService],
  exports: [TypeOrmModule, TemplatesService, TemplateInheritanceService],
})
export class TemplatesModule {}
