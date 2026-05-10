import { Injectable, Logger } from '@nestjs/common';
import {
  IMCPProvider,
  MCPTool,
  MCPToolCall,
  MCPToolResult,
} from '../../../../common/interfaces/mcp-provider.interface';
import { JiraService } from '../../../pipeline/jira/jira.service';
import { JiraSyncService } from '../../../pipeline/jira/jira-sync.service';

/**
 * Jira MCP Adapter
 *
 * Implements the MCP tool interface for Jira operations
 * (per backend.md Section 5.7).
 *
 * Available tools:
 * - jira_search: Search tickets by JQL or text
 * - jira_get_ticket: Get ticket details
 * - jira_sync: Trigger ticket sync
 * - jira_list_projects: List configured projects
 */
@Injectable()
export class JiraMcpAdapter implements IMCPProvider {
  readonly providerName = 'jira';
  private readonly logger = new Logger(JiraMcpAdapter.name);

  constructor(
    private readonly jiraService: JiraService,
    private readonly jiraSyncService: JiraSyncService,
  ) {}

  getAvailableTools(): MCPTool[] {
    return [
      {
        name: 'jira_search',
        description: 'Search Jira tickets by text or filters',
        inputSchema: {
          type: 'object',
          properties: {
            search: { type: 'string', description: 'Search text' },
            projectKey: { type: 'string', description: 'Filter by project key' },
            status: { type: 'string', description: 'Filter by ticket status' },
          },
        },
      },
      {
        name: 'jira_get_ticket',
        description: 'Get details for a specific Jira ticket',
        inputSchema: {
          type: 'object',
          properties: {
            ticketId: { type: 'string', description: 'Ticket UUID' },
          },
          required: ['ticketId'],
        },
      },
      {
        name: 'jira_sync',
        description: 'Trigger a manual Jira sync for specified projects',
        inputSchema: {
          type: 'object',
          properties: {
            projectKeys: {
              type: 'array',
              items: { type: 'string' },
              description: 'Project keys to sync (empty = all)',
            },
          },
        },
      },
      {
        name: 'jira_list_projects',
        description: 'List all configured Jira projects',
        inputSchema: { type: 'object', properties: {} },
      },
    ];
  }

  async executeTool(call: MCPToolCall): Promise<MCPToolResult> {
    this.logger.debug(`Executing MCP tool: ${call.toolName}`);

    try {
      switch (call.toolName) {
        case 'jira_search': {
          const result = await this.jiraService.getTickets({
            search: call.parameters.search,
            projectKey: call.parameters.projectKey,
            status: call.parameters.status,
            page: 1,
            pageSize: 10,
          });
          return { success: true, data: result };
        }

        case 'jira_get_ticket': {
          const ticket = await this.jiraService.getTicketById(call.parameters.ticketId);
          return { success: true, data: ticket };
        }

        case 'jira_sync': {
          // Using a default role of 'qa_lead' for MCP triggered syncs
          const syncResult = await this.jiraSyncService.syncTickets(
            call.userId || '',
            'qa_lead',
            call.parameters.projectKeys,
          );
          return { success: true, data: syncResult };
        }

        case 'jira_list_projects': {
          const projects = await this.jiraService.getProjects();
          return { success: true, data: projects };
        }

        default:
          return { success: false, error: `Unknown tool: ${call.toolName}` };
      }
    } catch (error: any) {
      this.logger.error(`MCP tool ${call.toolName} failed: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  async healthCheck(): Promise<boolean> {
    return true;
  }
}
