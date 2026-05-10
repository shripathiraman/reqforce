import { Module, Global, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';
import { AppConfig } from '../../../config/entities/app-config.entity';
import { LlmModule } from '../llm/llm.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([AppConfig]),
    forwardRef(() => LlmModule),
  ],
  controllers: [SettingsController],
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
