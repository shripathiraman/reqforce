import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TestCasesController } from './test-cases.controller';
import { TestCasesService } from './test-cases.service';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { TestStep } from '../../pipeline/generator/entities/test-step.entity';
import { AuditModule } from '../../../infrastructure/audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([TestCase, TestStep]),
    AuditModule,
  ],
  controllers: [TestCasesController],
  providers: [TestCasesService],
  exports: [TestCasesService],
})
export class TestCasesModule {}
