import {
  Controller,
  Get,
  Param,
  UseGuards,
  ParseUUIDPipe,
  Request,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { HitlService } from './hitl.service';
import { HitlStatus } from './entities/hitl-review.entity';

@ApiTags('HITL Workflows')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hitl')
export class HitlController {
  constructor(private readonly hitlService: HitlService) {}

  @Get('tasks')
  @ApiOperation({ summary: 'List pending HITL review tasks for the current user' })
  listMyTasks(@Request() req: any) {
    const tenantId = req.user.tenantId ?? '00000000-0000-0000-0000-000000000001';
    return this.hitlService.listPendingForUser(req.user.sub, tenantId);
  }

  @Get('tasks/all')
  @ApiOperation({ summary: 'List all HITL tasks for the tenant (admin/QA lead view)' })
  listAllTasks(
    @Request() req: any,
    @Query('status') status?: HitlStatus,
  ) {
    const tenantId = req.user.tenantId ?? '00000000-0000-0000-0000-000000000001';
    return this.hitlService.listAllForTenant(tenantId, status);
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: 'Get HITL task detail' })
  getTask(@Param('id', ParseUUIDPipe) id: string) {
    return this.hitlService.getById(id);
  }

  @Get('stats')
  @ApiOperation({ summary: 'HITL workload stats for tenant dashboard' })
  getStats(@Request() req: any) {
    const tenantId = req.user.tenantId ?? '00000000-0000-0000-0000-000000000001';
    return this.hitlService.getStats(tenantId);
  }
}
