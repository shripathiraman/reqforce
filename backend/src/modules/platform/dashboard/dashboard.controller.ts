import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiQuery,
} from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import {
  DashboardMetricsResponseDto,
  TestCaseStatsResponseDto,
  GenerationStatsResponseDto,
  TicketStatsResponseDto,
} from './dto/dashboard-response.dto';

@ApiTags('dashboard')
@ApiBearerAuth('bearer')
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  @ApiOperation({ summary: 'Get dashboard metrics (test cases, generation, tickets, budget)' })
  @ApiResponse({ status: 200, type: DashboardMetricsResponseDto })
  async getMetrics() {
    return this.dashboardService.getDashboardMetrics();
  }

  @Get('summary')
  @ApiOperation({ summary: 'Get KPI summary for dashboard cards' })
  @ApiResponse({ status: 200, description: 'KPI summary with pipeline status' })
  async getSummary() {
    return this.dashboardService.getSummary();
  }

  @Get('activity')
  @ApiOperation({ summary: 'Get recent activity feed from audit logs' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Recent activity items' })
  async getActivity(@Query('limit') limit?: number) {
    return this.dashboardService.getActivity(limit ? Number(limit) : 20);
  }

  @Get('queue-health')
  @ApiOperation({ summary: 'Get generation queue health status' })
  @ApiResponse({ status: 200, description: 'Queue health with recent failures' })
  async getQueueHealth() {
    return this.dashboardService.getQueueHealth();
  }

  @Get('recent-test-cases')
  @ApiOperation({ summary: 'Get recently generated test cases' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Recent test cases' })
  async getRecentTestCases(@Query('limit') limit?: number) {
    return this.dashboardService.getRecentTestCases(limit ? Number(limit) : 10);
  }

  @Get('export-status')
  @ApiOperation({ summary: 'Get export job status and history' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Export status with totals' })
  async getExportStatus(@Query('limit') limit?: number) {
    return this.dashboardService.getExportStatus(limit ? Number(limit) : 10);
  }

  @Get('token-usage-trend')
  @ApiOperation({ summary: 'Get daily token usage trend for charts' })
  @ApiQuery({ name: 'days', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Daily token usage breakdown' })
  async getTokenUsageTrend(@Query('days') days?: number) {
    return this.dashboardService.getTokenUsageTrend(days ? Number(days) : 30);
  }

  @Get('test-cases')
  @ApiOperation({ summary: 'Get test case statistics' })
  @ApiResponse({ status: 200, type: TestCaseStatsResponseDto })
  async getTestCaseStats() {
    return this.dashboardService.getTestCaseStats();
  }

  @Get('generation')
  @ApiOperation({ summary: 'Get generation job statistics' })
  @ApiResponse({ status: 200, type: GenerationStatsResponseDto })
  async getGenerationStats() {
    return this.dashboardService.getGenerationStats();
  }

  @Get('tickets')
  @ApiOperation({ summary: 'Get Jira ticket statistics' })
  @ApiResponse({ status: 200, type: TicketStatsResponseDto })
  async getTicketStats() {
    return this.dashboardService.getTicketStats();
  }
}
