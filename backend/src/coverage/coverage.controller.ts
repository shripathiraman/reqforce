import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { CoverageService } from './coverage.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('coverage')
@ApiBearerAuth('bearer')
@Controller('coverage')
@UseGuards(JwtAuthGuard)
export class CoverageController {
  constructor(private readonly coverageService: CoverageService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Get module-level coverage summary scores' })
  async getSummary(@Query('sprintId') sprintId?: string) {
    return this.coverageService.getSummary(sprintId);
  }

  @Get('tickets')
  @ApiOperation({ summary: 'Get per-ticket coverage details' })
  async getTickets(
    @Query('sprint') sprint?: string,
    @Query('module') module?: string,
    @Query('status') status?: string,
  ) {
    return this.coverageService.getTickets({ sprint, module, status });
  }

  @Get('gaps/:ticketId')
  @ApiOperation({ summary: 'Get LLM-powered gap analysis for a ticket' })
  async getGaps(
    @Param('ticketId') ticketId: string,
    @CurrentUser() user: any,
  ) {
    return this.coverageService.getGapAnalysis(ticketId, user.sub, user.role);
  }

  @Post('generate-missing')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Trigger pipeline for missing test cases' })
  async generateMissing(@Query('ticketId') ticketId: string) {
    // This would typically call the GeneratorService to queue a job
    // For now, we return accepted status
    return { message: 'Generation job triggered for missing coverage', ticketId };
  }
}
