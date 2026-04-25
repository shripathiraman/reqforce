import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LlmService, LlmCallOptions } from '../llm/llm.service';
import { LlmActionType } from '../llm/entities/token-usage.entity';
import { ChatIntent } from './entities/chat-message.entity';

/**
 * Intent Classifier Service
 *
 * Classifies user messages into intents using Groq LLM (per backend.md Section 5.3).
 *
 * Intents:
 * - query: informational question about test cases, stats, etc.
 * - action: request to generate, approve, reject, export, etc.
 * - jira: request involving Jira operations (fetch tickets, update issues)
 * - general: casual conversation, help, or greetings
 *
 * Model: Groq Llama-3.1-70B
 * Temperature: 0.3
 * Max Tokens: 256
 * Timeout: 10s
 */
@Injectable()
export class IntentClassifierService {
  private readonly logger = new Logger(IntentClassifierService.name);

  private readonly SYSTEM_PROMPT = `You are an intent classifier for an AI Test Case Generator chatbot.
Classify the user's message into exactly one of these intents:
- "query": The user is asking a question (e.g., "How many test cases are pending?", "Show me tests for the login module")
- "action": The user wants to perform an action (e.g., "Generate test cases for PROJ-123", "Approve all pending test cases", "Export to CSV")
- "jira": The user wants Jira-related operations (e.g., "Sync tickets from Jira", "What's the status of PROJ-456?", "Fetch latest tickets")
- "general": Greetings, help, or unrelated conversation (e.g., "Hello", "What can you do?", "Help")

Respond with ONLY a JSON object: {"intent": "query|action|jira|general", "confidence": 0.0-1.0, "entities": {}}
Extract relevant entities like ticket keys, module names, status filters, etc.`;

  constructor(
    private readonly llmService: LlmService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Classify the intent of a user message.
   */
  async classify(
    message: string,
    userId: string,
    userRole: string,
  ): Promise<{
    intent: ChatIntent;
    confidence: number;
    entities: Record<string, any>;
  }> {
    try {
      const callOptions: LlmCallOptions = {
        userId,
        userRole,
        actionType: LlmActionType.CHATBOT_QUERY,
      };

      const response = await this.llmService.generate(
        message,
        {
          maxTokens: this.configService.get<number>('llm.intentClassification.maxTokens',
            this.configService.get<number>('llm.intent.maxTokens', 256)),
          temperature: this.configService.get<number>('llm.intentClassification.temperature',
            this.configService.get<number>('llm.intent.temperature', 0.2)),
          responseFormat: 'json',
          systemPrompt: this.SYSTEM_PROMPT,
          timeoutMs: this.configService.get<number>('llm.intentClassification.timeoutMs',
            this.configService.get<number>('llm.intent.timeoutMs', 10000)),
        },
        callOptions,
        'simple',
      );

      const parsed = JSON.parse(response.content);

      return {
        intent: parsed.intent as ChatIntent,
        confidence: parsed.confidence || 0.8,
        entities: parsed.entities || {},
      };
    } catch (error: any) {
      this.logger.warn(`Intent classification failed: ${error.message}, defaulting to general`);
      return {
        intent: ChatIntent.GENERAL,
        confidence: 0.5,
        entities: {},
      };
    }
  }
}
