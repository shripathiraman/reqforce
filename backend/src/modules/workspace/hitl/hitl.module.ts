import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HitlReview } from './entities/hitl-review.entity';
import { HitlService } from './hitl.service';
import { HitlController } from './hitl.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([HitlReview]),
  ],
  providers: [HitlService],
  controllers: [HitlController],
  exports: [HitlService, TypeOrmModule],
})
export class HitlModule {}
