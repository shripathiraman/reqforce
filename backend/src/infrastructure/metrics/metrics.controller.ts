import { Controller, Get, Res } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiProduces } from '@nestjs/swagger';
import { Response } from 'express';
import { PrometheusController } from '@willsoto/nestjs-prometheus';

@ApiTags('metrics')
@Controller('metrics')
export class MetricsController extends PrometheusController {
  @Get()
  @ApiOperation({ summary: 'Get Prometheus formatted metrics', description: 'Returns all application metrics in Prometheus text exposition format. Includes HTTP request counts, latencies, active connections, generation job counters, and LLM token usage. Designed for scraping by Prometheus/Grafana. No authentication required.' })
  @ApiProduces('text/plain')
  @ApiResponse({ status: 200, description: 'Prometheus metrics in text exposition format (text/plain)' })
  async index(@Res({ passthrough: true }) response: Response) {
    return super.index(response);
  }
}
