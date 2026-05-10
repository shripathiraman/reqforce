import { Controller, Get, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditInterceptor } from '../../../infrastructure/audit/audit.interceptor';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { JiraService } from './jira.service';
import { JiraTicketStatsResponseDto } from './dto/jira-response.dto';

@ApiTags('jira')
@ApiBearerAuth('bearer')
@Controller('jira-tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class JiraTicketsController {
  constructor(private readonly jiraService: JiraService) {}

  @Get('stats')
  @ApiOperation({ summary: 'Get Jira ticket pipeline stats (alias route)' })
  @ApiResponse({ status: 200, description: 'Jira ticket stats', type: JiraTicketStatsResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getTicketStats() {
    return this.jiraService.getTicketStats();
  }
}
