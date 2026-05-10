import { Controller, Get, Query, UseGuards, StreamableFile, Response } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { Response as ExpressResponse } from 'express';
import { TokenUsageService } from './token-usage.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import {
  TokenUsageQueryDto,
  PaginatedTokenUsageResponseDto,
  TokenUsageSummaryDto,
} from './dto/token-usage.dto';
import { LlmProvider, LlmActionType, LlmCallStatus } from '../llm/entities/token-usage.entity';

@ApiTags('token-usage')
@ApiBearerAuth('bearer')
@Controller('token-usage')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class TokenUsageController {
  constructor(private readonly tokenUsageService: TokenUsageService) {}

  @Get()
  @ApiOperation({
    summary: 'Get paginated token usage records',
    description:
      'Returns a paginated list of LLM API calls with filtering and sorting options. Includes user information and related entity details. Admin-only.',
  })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 1 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  @ApiQuery({ name: 'startDate', required: false, type: String, example: '2026-04-01' })
  @ApiQuery({ name: 'endDate', required: false, type: String, example: '2026-04-30' })
  @ApiQuery({
    name: 'provider',
    required: false,
    type: String,
    enum: ['openai', 'groq', 'testleaf', 'gemini', 'anthropic'],
  })
  @ApiQuery({
    name: 'actionType',
    required: false,
    type: String,
    enum: ['parsing', 'generation', 'chatbot_query', 'chatbot_action', 'chatbot_jira'],
  })
  @ApiQuery({ name: 'status', required: false, type: String, enum: ['success', 'failed', 'timeout'] })
  @ApiQuery({ name: 'sortBy', required: false, type: String, example: 'createdAt' })
  @ApiQuery({ name: 'sortOrder', required: false, type: String, enum: ['ASC', 'DESC'] })
  @ApiResponse({
    status: 200,
    description: 'Paginated token usage records',
    type: PaginatedTokenUsageResponseDto,
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getTokenUsageList(@Query() query: TokenUsageQueryDto): Promise<PaginatedTokenUsageResponseDto> {
    return this.tokenUsageService.getTokenUsageList(query);
  }

  @Get('summary')
  @ApiOperation({
    summary: 'Get token usage summary with charts data',
    description:
      'Returns aggregated statistics for the specified period including total costs, token counts, call counts, and breakdowns by action type and provider. Includes daily cost trend for charting. Admin-only.',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String, example: '2026-04-01' })
  @ApiQuery({ name: 'endDate', required: false, type: String, example: '2026-04-30' })
  @ApiResponse({
    status: 200,
    description: 'Token usage summary with breakdowns and trends',
    type: TokenUsageSummaryDto,
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async getTokenUsageSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<TokenUsageSummaryDto> {
    return this.tokenUsageService.getTokenUsageSummary(startDate, endDate);
  }

  @Get('export')
  @ApiOperation({
    summary: 'Export token usage as CSV',
    description: 'Export filtered token usage records as a CSV file for download. Supports same filters as list endpoint. Admin-only.',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'provider', required: false, type: String })
  @ApiQuery({ name: 'actionType', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiResponse({ status: 200, description: 'CSV file stream' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin required)' })
  async exportTokenUsage(
    @Query() query: TokenUsageQueryDto,
    @Response({ passthrough: true }) res: ExpressResponse,
  ): Promise<StreamableFile> {
    const csv = await this.tokenUsageService.exportTokenUsageAsCSV(query);
    const buffer = Buffer.from(csv, 'utf-8');

    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];

    res.set({
      'Content-Disposition': `attachment; filename="token-usage-${dateStr}.csv"`,
      'Content-Type': 'text/csv',
      'Content-Length': buffer.length,
    });

    return new StreamableFile(buffer);
  }
}
