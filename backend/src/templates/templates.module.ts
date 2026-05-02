import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Template } from './entities/template.entity';
import { TemplatesService } from './templates.service';
import { TemplatesController } from './templates.controller';
import { TemplateInheritanceService } from './template-inheritance.service';

@Module({
  imports: [TypeOrmModule.forFeature([Template])],
  controllers: [TemplatesController],
  providers: [TemplatesService, TemplateInheritanceService],
  exports: [TypeOrmModule, TemplatesService, TemplateInheritanceService],
})
export class TemplatesModule {}
