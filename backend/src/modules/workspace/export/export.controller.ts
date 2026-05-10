import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiQuery,
  ApiBody,
  ApiProduces,
} from '@nestjs/swagger';
import { Response } from 'express';
import * as fs from 'fs';
import { ExportService } from './export.service';
import { ExportRequestDto } from './dto/export-request.dto';
import { ExportJobResponseDto, PaginatedExportsResponseDto } from './dto/export-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

/**
 * Export Controller
 *
 * REST endpoints for test case export (per backend.md Section 3.6).
 */
@ApiTags('exports')
@ApiBearerAuth('bearer')
@Controller('export')
@UseGuards(JwtAuthGuard)
export class ExportController {
  constructor(private readonly exportService: ExportService) {}

  /**
   * POST /api/v1/export — Create and execute an export
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Export test cases (CSV, Excel, or PDF)', description: 'Creates an export job that generates a downloadable file containing test cases. Filter by specific IDs, status, module, or story key. The job processes asynchronously; poll GET /export/:id for status.' })
  @ApiBody({ type: ExportRequestDto })
  @ApiResponse({ status: 201, description: 'Export job created and processing', type: ExportJobResponseDto })
  @ApiResponse({ status: 400, description: 'No test cases match the specified criteria' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async createExport(
    @Body() dto: ExportRequestDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.exportService.createExport(dto, userId);
  }

  /**
   * GET /api/v1/export/preview — Get live preview stats (record count, size, time estimate)
   */
  @Get('preview')
  @ApiOperation({ summary: 'Get export preview', description: 'Returns live record count and size/time estimates based on the specified filters and format.' })
  @ApiQuery({ name: 'format', required: false, type: String, description: 'Export format', example: 'csv' })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'priority', required: false, type: String })
  @ApiQuery({ name: 'testCaseType', required: false, type: String })
  @ApiQuery({ name: 'module', required: false, type: String })
  @ApiQuery({ name: 'ticketKey', required: false, type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiResponse({ status: 200, description: 'Preview stats' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getPreview(
    @Query('format') format = 'csv',
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('testCaseType') testCaseType?: string,
    @Query('module') module?: string,
    @Query('ticketKey') ticketKey?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.exportService.getExportPreview(
      { status, priority, testCaseType, module, storyKey: ticketKey, startDate, endDate },
      format,
    );
  }

  /**
   * GET /api/v1/export/modules — Get distinct modules from test cases
   */
  @Get('modules')
  @ApiOperation({ summary: 'Get distinct modules', description: 'Returns a list of distinct module names found in test cases, for populating filter dropdowns.' })
  @ApiResponse({ status: 200, description: 'List of module names', type: [String] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getModules() {
    return this.exportService.getModules();
  }

  /**
   * GET /api/v1/export/:id — Get export job status
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get export job status', description: 'Returns the current status of an export job. Poll this endpoint until status is "completed" or "failed".' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Export job UUID' })
  @ApiResponse({ status: 200, description: 'Export job details', type: ExportJobResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Export job not found' })
  async getExportJob(@Param('id', ParseUUIDPipe) id: string) {
    return this.exportService.getExportJob(id);
  }

  /**
   * GET /api/v1/export/:id/download — Download exported file
   */
  @Get(':id/download')
  @ApiOperation({ summary: 'Download exported file', description: 'Downloads the generated export file. Only available when the export job status is "completed". Returns the file as a binary stream with appropriate Content-Type and Content-Disposition headers.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Export job UUID' })
  @ApiProduces('text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/pdf')
  @ApiResponse({ status: 200, description: 'File download (binary stream)' })
  @ApiResponse({ status: 400, description: 'Export not ready or failed' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async download(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
    @Res() res: Response,
  ) {
    const download = await this.exportService.getDownloadPath(id, userId);

    res.setHeader('Content-Type', download.mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${download.fileName}"`,
    );

    const fileStream = fs.createReadStream(download.filePath);
    fileStream.pipe(res);
  }

  /**
   * DELETE /api/v1/export/:id — Delete an export job and its file
   */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete export job', description: 'Deletes an export job record and its generated file from disk.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Export job UUID' })
  @ApiResponse({ status: 204, description: 'Export deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Export job not found' })
  async deleteExport(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.exportService.deleteExport(id, userId);
  }

  /**
   * GET /api/v1/export/history — List user's export history
   */
  @Get()
  @ApiOperation({ summary: 'List export history', description: 'Returns the authenticated user\'s export job history, sorted by most recent. Includes job status, format, file size, and completion time.' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (1-based)', example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, type: Number, description: 'Items per page', example: 20 })
  @ApiResponse({ status: 200, description: 'Export history', type: PaginatedExportsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getHistory(
    @CurrentUser('sub') userId: string,
    @Query('page') page = 1,
    @Query('pageSize') pageSize = 20,
  ) {
    return this.exportService.getExportHistory(userId, page, pageSize);
  }
}
