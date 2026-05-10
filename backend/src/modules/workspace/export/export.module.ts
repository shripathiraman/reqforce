import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExportController } from './export.controller';
import { ExportService } from './export.service';
import { CsvExportAdapter } from './adapters/csv-export.adapter';
import { ExcelExportAdapter } from './adapters/excel-export.adapter';
import { PdfExportAdapter } from './adapters/pdf-export.adapter';
import { ZephyrExportAdapter } from './adapters/zephyr-export.adapter';
import { ExportJob } from './entities/export-job.entity';
import { TestCase } from '../../pipeline/generator/entities/test-case.entity';
import { TestStep } from '../../pipeline/generator/entities/test-step.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ExportJob, TestCase, TestStep])],
  controllers: [ExportController],
  providers: [ExportService, CsvExportAdapter, ExcelExportAdapter, PdfExportAdapter, ZephyrExportAdapter],
  exports: [ExportService],
})
export class ExportModule {}
