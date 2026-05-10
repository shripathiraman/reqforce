import { Logger } from '@nestjs/common';
import {
  ILLMProvider,
  LLMOptions,
  LLMResponse,
  ModelInfo,
  ParsedResponse,
} from '../../../../common/interfaces/llm-provider.interface';
import { ZodSchema, ZodError } from 'zod';

/**
 * Base LLM Provider
 *
 * Abstract base class for all LLM providers.
 * Provides common retry logic, error handling, and response parsing.
 *
 * Concrete implementations: OpenAIProvider, GroqProvider
 * Future: On-prem model provider (Stage 2), fine-tuned model provider (Stage 3)
 */
export abstract class BaseLlmProvider implements ILLMProvider {
  protected readonly logger: Logger;
  abstract readonly name: string;

  constructor(providerName: string) {
    this.logger = new Logger(`LLM:${providerName}`);
  }

  abstract generate(prompt: string, options: LLMOptions): Promise<LLMResponse>;
  abstract getModelInfo(): ModelInfo;
  abstract healthCheck(): Promise<boolean>;
  abstract estimateTokens(text: string): number;

  /** Swap the API key and reinitialize the underlying client if the key has changed. */
  abstract updateApiKey(key: string): void;

  /**
   * Generate structured output and validate against a Zod schema.
   * If validation fails, retries with a corrective prompt (max 2 retries).
   */
  async parse<T>(
    content: string,
    schema: ZodSchema<T>,
    options: LLMOptions,
  ): Promise<ParsedResponse<T>> {
    const maxRetries = options.retryCount ?? 2;
    let lastError: Error | null = null;
    let currentPrompt = content;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await this.generate(currentPrompt, {
          ...options,
          responseFormat: 'json',
        });

        // Parse the raw content as JSON
        const rawJson = this.extractJson(response.content);
        const parsed = JSON.parse(rawJson);

        // Validate against Zod schema
        const validated = schema.parse(parsed);

        return {
          data: validated,
          raw: response.content,
          usage: response.usage,
        };
      } catch (error) {
        lastError = error as Error;

        if (error instanceof ZodError) {
          this.logger.warn(
            `Schema validation failed (attempt ${attempt + 1}/${maxRetries + 1}): ${error.message}`,
          );

          // Build corrective prompt for retry
          if (attempt < maxRetries) {
            const validationErrors = error.errors
              .map((e) => `${e.path.join('.')}: ${e.message}`)
              .join('\n');

            currentPrompt = `The previous response did not match the required schema.\nErrors:\n${validationErrors}\nPlease regenerate following the exact schema provided.\n\nOriginal request:\n${content}`;
          }
        } else if (error instanceof SyntaxError) {
          this.logger.warn(
            `JSON parsing failed (attempt ${attempt + 1}/${maxRetries + 1}): ${error.message}`,
          );

          if (attempt < maxRetries) {
            currentPrompt = `The previous response was not valid JSON. Please return ONLY valid JSON with no additional text.\n\nOriginal request:\n${content}`;
          }
        } else {
          // Non-validation error (network, timeout) — don't retry via corrective prompt
          throw error;
        }
      }
    }

    throw new Error(
      `Failed to get valid response after ${maxRetries + 1} attempts: ${lastError?.message}`,
    );
  }

  /**
   * Extract JSON from a response that might contain markdown code fences
   * or other surrounding text.
   */
  protected extractJson(content: string): string {
    // Try to extract JSON from markdown code blocks
    const jsonBlockMatch = content.match(/```(?:json)?\s*\n?([\s\S]*?)\n?```/);
    if (jsonBlockMatch) {
      return jsonBlockMatch[1].trim();
    }

    // Try to find JSON object or array
    const jsonMatch = content.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (jsonMatch) {
      return jsonMatch[1].trim();
    }

    // Return as-is and let JSON.parse handle it
    return content.trim();
  }

  /**
   * Calculate the cost of a call based on token usage.
   */
  protected calculateCost(
    inputTokens: number,
    outputTokens: number,
    costPerInputToken: number,
    costPerOutputToken: number,
  ): number {
    return inputTokens * costPerInputToken + outputTokens * costPerOutputToken;
  }
}
