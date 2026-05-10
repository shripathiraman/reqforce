import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TokenUsageController } from './token-usage.controller';
import { TokenUsageService } from './token-usage.service';
import { TokenUsage } from '../llm/entities/token-usage.entity';
import { User } from '../../../modules/identity/users/entities/user.entity';

@Module({
  imports: [TypeOrmModule.forFeature([TokenUsage, User])],
  controllers: [TokenUsageController],
  providers: [TokenUsageService],
  exports: [TokenUsageService],
})
export class TokenUsageModule {}
