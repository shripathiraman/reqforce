import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage, ChatMessageRole, ChatIntent } from './entities/chat-message.entity';
import { IntentClassifierService } from './intent-classifier.service';
import { JiraMcpAdapter } from './mcp/jira-mcp.adapter';
import { LlmService, LlmCallOptions } from '../../platform/llm/llm.service';
import { LlmActionType, RelatedEntityType } from '../../platform/llm/entities/token-usage.entity';
import { SettingsService } from '../../platform/settings/settings.service';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';
import type { LlmConfig } from '../../../config/llm.config';

/**
 * Chatbot Service
 *
 * Orchestrates the chatbot conversation flow (per backend.md Section 4.4):
 *
 * 1. User sends message
 * 2. IntentClassifier determines intent (query / action / jira / general)
 * 3. Route to appropriate handler:
 *    - query: search internal data, respond with summary
 *    - action: execute via appropriate service, confirm
 *    - jira: call Jira MCP adapter, respond with results
 *    - general: respond with help or conversational reply
 * 4. Store message + response, update session
 */
@Injectable()
export class ChatbotService {
  private readonly logger = new Logger(ChatbotService.name);

  private readonly SYSTEM_PROMPT = `You are an AI assistant for a Test Case Generation platform.
You help QA teams generate, review, and manage test cases.

You can:
- Answer questions about test cases, Jira tickets, and project status
- Generate test cases from Jira tickets
- Search and filter existing test cases
- Interact with Jira (search tickets, sync projects)
- Export test cases to CSV/Excel/PDF
- Show dashboard stats and budget information

Be concise, professional, and helpful. When providing data, format it clearly.
If you used a tool, summarize the results in a user-friendly way.`;

  constructor(
    @InjectRepository(ChatSession)
    private readonly sessionRepository: Repository<ChatSession>,
    @InjectRepository(ChatMessage)
    private readonly messageRepository: Repository<ChatMessage>,
    private readonly intentClassifier: IntentClassifierService,
    private readonly jiraMcpAdapter: JiraMcpAdapter,
    private readonly llmService: LlmService,
    private readonly configService: ConfigService,
    private readonly settingsService: SettingsService,
    private readonly langfuse: LangfuseService,
  ) {}

  // ─── Session Management ────────────────────────────────────

  async createSession(userId: string, tenantId: string, title?: string): Promise<ChatSession> {
    const session = this.sessionRepository.create({
      userId,
      tenantId,
      title: title || 'New Chat',
      isActive: true,
    });
    return this.sessionRepository.save(session);
  }

  async getSessions(userId: string) {
    return this.sessionRepository.find({
      where: { userId, isActive: true },
      order: { updatedAt: 'DESC' },
    });
  }

  async getSession(sessionId: string, userId: string) {
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId, userId },
    });
    if (!session) {
      throw new NotFoundException('Chat session not found');
    }
    return session;
  }

  async getSessionMessages(sessionId: string, userId: string) {
    await this.getSession(sessionId, userId); // Verify ownership
    return this.messageRepository.find({
      where: { sessionId },
      order: { createdAt: 'ASC' },
    });
  }

  async deleteSession(sessionId: string, userId: string): Promise<void> {
    const session = await this.getSession(sessionId, userId);
    session.isActive = false;
    await this.sessionRepository.save(session);
  }

  async submitFeedback(
    messageId: string,
    userId: string,
    rating: 'positive' | 'negative',
    comment?: string,
  ): Promise<ChatMessage> {
    const message = await this.messageRepository.findOne({
      where: { id: messageId },
    });

    if (!message) {
      throw new NotFoundException('Chat message not found');
    }

    // Verify ownership via session
    const session = await this.sessionRepository.findOne({
      where: { id: message.sessionId, userId },
    });

    if (!session) {
      throw new NotFoundException('Chat session not found');
    }

    message.feedbackRating = rating;
    message.feedbackComment = comment || null;
    message.feedbackGivenAt = new Date();

    const savedMessage = await this.messageRepository.save(message);

    // Submit to Langfuse if traceId exists
    if (message.langfuseTraceId) {
      this.langfuse.score(
        message.langfuseTraceId,
        'user-feedback',
        rating === 'positive' ? 1 : 0,
        comment
      );
    }

    return savedMessage;
  }

  private async buildFeedbackContext(sessionId: string): Promise<string> {
    // Query recent negative feedback for this session
    const negativeMessages = await this.messageRepository.find({
      where: { sessionId, feedbackRating: 'negative' as any },
      order: { feedbackGivenAt: 'DESC' },
      take: 3,
    });

    if (negativeMessages.length === 0) {
      return '';
    }

    let feedbackContext = '\n\nIMPORTANT: Note the following feedback on your previous responses in this session:\n';
    for (const msg of negativeMessages) {
      feedbackContext += `- You previously said: "${msg.content.slice(0, 100)}..."\n`;
      feedbackContext += `  User feedback: ${msg.feedbackComment || 'Disliked the response'}\n`;
    }
    feedbackContext += '\nPlease adjust your tone and content to avoid these issues.';

    return feedbackContext;
  }

  // ─── Message Handling ──────────────────────────────────────

  /**
   * Process a user message and generate a response.
   */
  async sendMessage(
    sessionId: string,
    userId: string,
    userRole: string,
    content: string,
  ): Promise<ChatMessage> {
    const session = await this.getSession(sessionId, userId);

    // 1. Save user message
    const userMessage = this.messageRepository.create({
      sessionId,
      role: ChatMessageRole.USER,
      content,
      tenantId: session.tenantId,
    });
    await this.messageRepository.save(userMessage);

    // 2. Classify intent
    const classification = await this.intentClassifier.classify(
      content,
      userId,
      userRole,
    );

    userMessage.intent = classification.intent;
    await this.messageRepository.save(userMessage);

    // 3. Handle by intent
    let response: any;
    let toolCalls: Record<string, any>[] | null = null;
    let toolResults: Record<string, any>[] | null = null;

    switch (classification.intent) {
      case ChatIntent.JIRA: {
        const mcpResult = await this.handleJiraIntent(
          content,
          classification.entities,
          userId,
        );
        toolCalls = mcpResult.toolCalls;
        toolResults = mcpResult.toolResults;
        response = await this.generateResponse(
          sessionId,
          content,
          classification,
          toolResults,
          userId,
          userRole,
        );
        break;
      }

      case ChatIntent.ACTION:
      case ChatIntent.QUERY:
      case ChatIntent.GENERAL:
      default: {
        response = await this.generateResponse(
          sessionId,
          content,
          classification,
          null,
          userId,
          userRole,
        );
        break;
      }
    }

    // 4. Save assistant response
    const assistantMessage = this.messageRepository.create({
      sessionId,
      role: ChatMessageRole.ASSISTANT,
      content: response.content,
      intent: classification.intent,
      toolCalls,
      toolResults,
      langfuseTraceId: response.traceId,
      tenantId: session.tenantId,
    });

    await this.messageRepository.save(assistantMessage);

    // 5. Update session title (on first message)
    const messageCount = await this.messageRepository.count({
      where: { sessionId },
    });
    if (messageCount <= 2 && session.title === 'New Chat') {
      session.title = content.slice(0, 100);
      await this.sessionRepository.save(session);
    }

    return assistantMessage;
  }

  // ─── Private Handlers ──────────────────────────────────────

  private async handleJiraIntent(
    content: string,
    entities: Record<string, any>,
    userId: string,
  ) {
    const toolCalls: Record<string, any>[] = [];
    const toolResults: Record<string, any>[] = [];

    // Determine which Jira tool to call based on entities
    if (entities.ticketKey || entities.ticketId) {
      const call = {
        toolName: 'jira_get_ticket',
        parameters: { ticketId: entities.ticketId || entities.ticketKey },
        userId,
      };
      toolCalls.push(call);
      const result = await this.jiraMcpAdapter.executeTool(call);
      toolResults.push(result);
    } else if (entities.sync || content.toLowerCase().includes('sync')) {
      const call = {
        toolName: 'jira_sync',
        parameters: { projectKeys: entities.projectKeys || [] },
        userId,
      };
      toolCalls.push(call);
      const result = await this.jiraMcpAdapter.executeTool(call);
      toolResults.push(result);
    } else {
      // Default: search
      const call = {
        toolName: 'jira_search',
        parameters: {
          search: entities.search || content,
          projectKey: entities.projectKey,
        },
        userId,
      };
      toolCalls.push(call);
      const result = await this.jiraMcpAdapter.executeTool(call);
      toolResults.push(result);
    }

    return { toolCalls, toolResults };
  }

  private async generateResponse(
    sessionId: string,
    userMessage: string,
    classification: { intent: ChatIntent; entities: Record<string, any> },
    toolResults: Record<string, any>[] | null,
    userId: string,
    userRole: string,
  ): Promise<any> {
    // Build conversation history (last 10 messages for context)
    const history = await this.messageRepository.find({
      where: { sessionId },
      order: { createdAt: 'ASC' },
      take: 10,
    });

    let contextPrompt = userMessage;

    if (toolResults && toolResults.length > 0) {
      contextPrompt += `\n\nTool Results:\n${JSON.stringify(toolResults, null, 2)}`;
    }

    contextPrompt += `\n\nClassified Intent: ${classification.intent}`;

    if (history.length > 0) {
      const historyStr = history
        .slice(-6) // last 6 messages
        .map((m) => `${m.role}: ${m.content.slice(0, 200)}`)
        .join('\n');
      contextPrompt = `Conversation History:\n${historyStr}\n\nCurrent Message: ${contextPrompt}`;
    }

    // Append feedback context
    const feedbackContext = await this.buildFeedbackContext(sessionId);
    const systemPrompt = this.SYSTEM_PROMPT + feedbackContext;

    const callOptions: LlmCallOptions = {
      userId,
      userRole,
      actionType:
        classification.intent === ChatIntent.JIRA
          ? LlmActionType.CHATBOT_JIRA
          : classification.intent === ChatIntent.ACTION
          ? LlmActionType.CHATBOT_ACTION
          : LlmActionType.CHATBOT_QUERY,
      relatedEntityType: RelatedEntityType.CHAT_SESSION,
      relatedEntityId: sessionId,
    };

    const llmSettings = await this.settingsService.getLlmSettings();
    const wf = (llmSettings as unknown as LlmConfig).smartHelper;

    const response = await this.llmService.generate(
      contextPrompt,
      {
        maxTokens: wf?.maxTokens ?? 2048,
        temperature: wf?.temperature ?? 0.5,
        systemPrompt: systemPrompt,
        timeoutMs: wf?.timeoutMs ?? 30000,
      },
      callOptions,
      'large',
    );

    return response;
  }
}
