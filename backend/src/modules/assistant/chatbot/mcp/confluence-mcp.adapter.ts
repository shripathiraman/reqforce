import { Injectable, Logger } from '@nestjs/common';
import {
  IMCPProvider,
  MCPTool,
  MCPToolCall,
  MCPToolResult,
} from '../../../../common/interfaces/mcp-provider.interface';

/**
 * Confluence MCP Adapter (Stage 2 — Stub)
 *
 * Placeholder for Confluence integration via MCP tools.
 * Currently returns "not implemented" for all tools.
 *
 * Stage 2 will add:
 * - confluence_search: Search Confluence pages
 * - confluence_get_page: Get page content
 * - confluence_create_page: Create test plan pages
 */
@Injectable()
export class ConfluenceMcpAdapter implements IMCPProvider {
  readonly providerName = 'confluence';
  private readonly logger = new Logger(ConfluenceMcpAdapter.name);

  getAvailableTools(): MCPTool[] {
    return [
      {
        name: 'confluence_search',
        description: '[Stage 2] Search Confluence pages',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search query' },
          },
          required: ['query'],
        },
      },
      {
        name: 'confluence_get_page',
        description: '[Stage 2] Get Confluence page content',
        inputSchema: {
          type: 'object',
          properties: {
            pageId: { type: 'string', description: 'Confluence page ID' },
          },
          required: ['pageId'],
        },
      },
    ];
  }

  async executeTool(call: MCPToolCall): Promise<MCPToolResult> {
    this.logger.debug(`Confluence MCP tool called (stub): ${call.toolName}`);
    return {
      success: false,
      error: `Confluence integration will be available in Stage 2. Tool: ${call.toolName}`,
    };
  }

  async healthCheck(): Promise<boolean> {
    return false; // Not yet implemented
  }
}
