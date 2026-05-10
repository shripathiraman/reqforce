import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
  Request,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RequirementWorkflowService } from './requirement-workflow.service';
import { IsString, IsUUID, IsOptional } from 'class-validator';

class StartWorkflowDto {
  @IsUUID()
  jiraTicketId!: string;

  @IsUUID()
  projectId!: string;
}

class SubmitHitlDecisionDto {
  @IsString()
  decision!: 'approved' | 'rejected' | 'requested_changes';

  @IsOptional()
  @IsString()
  reason?: string;
}

@ApiTags('Requirement Workflow')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('requirements')
export class RequirementWorkflowController {
  constructor(private readonly workflowService: RequirementWorkflowService) {}

  @Post('workflow/start')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Start end-to-end requirement workflow (extract → score → generate → export)' })
  @ApiResponse({ status: 202, description: 'Workflow started — poll /workflow/:id for status' })
  async startWorkflow(
    @Body() dto: StartWorkflowDto,
    @Request() req: any,
  ) {
    return this.workflowService.startWorkflow({
      jiraTicketId: dto.jiraTicketId,
      projectId: dto.projectId,
      tenantId: req.user.tenantId ?? '00000000-0000-0000-0000-000000000001',
      userId: req.user.sub,
      userRole: req.user.role,
    });
  }

  @Get('workflow/:id')
  @ApiOperation({ summary: 'Get workflow state (for real-time polling)' })
  getWorkflowState(@Param('id', ParseUUIDPipe) id: string) {
    return this.workflowService.getWorkflowState(id);
  }

  @Get('workflow')
  @ApiOperation({ summary: 'List recent workflows for current tenant' })
  listWorkflows(@Request() req: any) {
    const tenantId = req.user.tenantId ?? '00000000-0000-0000-0000-000000000001';
    return this.workflowService.listWorkflowsByTenant(tenantId);
  }

  @Post('hitl/:hitlReviewId/decide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit HITL decision (approve/reject/requested_changes)' })
  async submitHitlDecision(
    @Param('hitlReviewId', ParseUUIDPipe) hitlReviewId: string,
    @Body() dto: SubmitHitlDecisionDto,
    @Request() req: any,
  ) {
    const decisionMap: Record<string, any> = {
      approved: 'approved',
      rejected: 'rejected',
      requested_changes: 'requested_changes',
    };

    return this.workflowService.resumeAfterHitl(
      hitlReviewId,
      decisionMap[dto.decision],
      dto.reason ?? '',
      req.user.sub,
    );
  }
}
