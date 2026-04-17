/**
 * MCP (Model Context Protocol) Provider Interface
 *
 * Abstraction for MCP tool adapters that allow the chatbot
 * to interact with external services (per backend.md Section 10.1).
 *
 * Stage 1: AtlassianMCPAdapter (Jira search, issue fetch)
 * Stage 2: + ConfluenceMCP, SlackMCP
 */

export interface MCPToolCall {
  toolName: string;
  parameters: Record<string, any>;
  userId?: string;
}

export interface MCPToolResult {
  success: boolean;
  data?: any;
  error?: string;
}

export interface MCPTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface IMCPProvider {
  /** Provider name (e.g., 'atlassian', 'confluence', 'slack') */
  readonly providerName: string;

  /** List available tools this provider exposes */
  getAvailableTools(): MCPTool[];

  /** Execute a tool call */
  executeTool(call: MCPToolCall): Promise<MCPToolResult>;

  /** Check if the MCP provider is available */
  healthCheck(): Promise<boolean>;
}
