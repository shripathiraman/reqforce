import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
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
  ApiBody,
} from '@nestjs/swagger';
import { TestCasesService } from './test-cases.service';
import { TestCaseFilterDto } from './dto/test-case-filter.dto';
import { UpdateTestCaseDto } from './dto/update-test-case.dto';
import { RejectTestCaseDto } from './dto/reject-test-case.dto';
import { BulkActionDto } from './dto/bulk-action.dto';
import {
  TestCaseWithStepsResponseDto,
  PaginatedTestCasesResponseDto,
  BulkActionResponseDto,
} from './dto/test-case-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { UseInterceptors } from '@nestjs/common';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';

/**
 * Test Cases Controller
 *
 * REST endpoints for test case management (per backend.md Section 3.5).
 */
@ApiTags('test-cases')
@ApiBearerAuth('bearer')
@Controller('test-cases')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class TestCasesController {
  constructor(private readonly testCasesService: TestCasesService) {}

  /**
   * GET /api/v1/test-cases — List test cases (paginated, filterable)
   */
  @Get()
  @ApiOperation({ summary: 'List test cases (filterable by module, type, status, story)', description: 'Returns a paginated list of generated test cases. Supports filtering by module, test type (functional, edge, negative, integration, regression), review status (draft, approved, rejected, archived), Jira story key, and priority. Results include step count but not full steps — use GET /:id for that.' })
  @ApiResponse({ status: 200, description: 'Paginated list of test cases', type: PaginatedTestCasesResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async findAll(@Query() filters: TestCaseFilterDto) {
    return this.testCasesService.findAll(filters);
  }

  /**
   * GET /api/v1/test-cases/:id — Get test case with all steps
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get test case with all steps', description: 'Returns full test case details including all test steps (action, expected result, test data), metadata, generation source, and review history.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Test case UUID' })
  @ApiResponse({ status: 200, description: 'Test case with steps', type: TestCaseWithStepsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Test case not found' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.testCasesService.findById(id);
  }

  /**
   * PATCH /api/v1/test-cases/:id — Inline edit test case
   */
  @Patch(':id')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @ApiOperation({ summary: 'Inline edit test case (title, steps, priority, module)', description: 'Updates test case fields and/or steps. Only provided fields are changed. Steps can be reordered, added, or removed. Requires admin, qa_lead, or qa_tester role.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Test case UUID' })
  @ApiBody({ type: UpdateTestCaseDto })
  @ApiResponse({ status: 200, description: 'Updated test case with steps', type: TestCaseWithStepsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  @ApiResponse({ status: 404, description: 'Test case not found' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTestCaseDto,
  ) {
    return this.testCasesService.update(id, dto);
  }

  /**
   * POST /api/v1/test-cases/:id/approve — Approve test case
   */
  @Post(':id/approve')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a test case', description: 'Transitions test case status from draft \u2192 approved. Sets the reviewer ID and approval timestamp. Requires admin or qa_lead role.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Test case UUID' })
  @ApiResponse({ status: 200, description: 'Test case approved', type: TestCaseWithStepsResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status for approval (must be in draft state)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin or qa_lead required)' })
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.testCasesService.approve(id, userId);
  }

  /**
   * POST /api/v1/test-cases/:id/reject — Reject test case with reason
   */
  @Post(':id/reject')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a test case with reason', description: 'Transitions test case status from draft \u2192 rejected. A rejection reason is required and stored for feedback. Requires admin or qa_lead role.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Test case UUID' })
  @ApiBody({ type: RejectTestCaseDto })
  @ApiResponse({ status: 200, description: 'Test case rejected', type: TestCaseWithStepsResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid status for rejection (must be in draft state)' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin or qa_lead required)' })
  async reject(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectTestCaseDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.testCasesService.reject(id, dto, userId);
  }

  /**
   * POST /api/v1/test-cases/:id/regenerate — Regenerate test case
   */
  @Post(':id/regenerate')
  @Roles('admin', 'qa_lead', 'qa_tester')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive and regenerate test case', description: 'Archives the current test case and queues the source ticket for regeneration. The original test case is preserved with archived status. Requires admin, qa_lead, or qa_tester role.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Test case UUID' })
  @ApiResponse({ status: 200, description: 'Test case archived, regeneration job queued' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions' })
  async regenerate(@Param('id', ParseUUIDPipe) id: string) {
    return this.testCasesService.regenerate(id);
  }

  /**
   * POST /api/v1/test-cases/bulk-action — Bulk approve/reject/regenerate
   */
  @Post('bulk-action')
  @Roles('admin', 'qa_lead')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk approve, reject, or regenerate test cases', description: 'Applies the specified action (approve, reject, regenerate) to multiple test cases at once. Returns per-item results with success/failure status. Partial success is possible — some items may fail while others succeed.' })
  @ApiBody({ type: BulkActionDto })
  @ApiResponse({ status: 200, description: 'Bulk action results', type: BulkActionResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 403, description: 'Insufficient permissions (admin or qa_lead required)' })
  async bulkAction(
    @Body() dto: BulkActionDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.testCasesService.bulkAction(dto, userId);
  }
}
