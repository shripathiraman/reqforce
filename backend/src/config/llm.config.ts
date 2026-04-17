import { registerAs } from '@nestjs/config';

export const llmConfig = registerAs('llm', () => ({
  primary: {
    provider: process.env.PRIMARY_PROVIDER || 'groq',
    apiKey: process.env.PRIMARY_API_KEY || '',
    simpleModel: process.env.PRIMARY_MODEL_SIMPLE || 'llama-3.1-8b-instant',
    largeModel: process.env.PRIMARY_MODEL_LARGE || 'llama-3.3-70b-versatile',
  },
  fallback: {
    provider: process.env.FALLBACK_PROVIDER || 'openai',
    apiKey: process.env.FALLBACK_API_KEY || '',
    simpleModel: process.env.FALLBACK_MODEL_SIMPLE || 'gpt-4o-mini',
    largeModel: process.env.FALLBACK_MODEL_LARGE || 'gpt-4o',
  },
  // Task-specific tuning — all exposed as env vars
  parsing: {
    temperature: parseFloat(process.env.LLM_PARSING_TEMPERATURE || '0.1'),
    maxTokens: parseInt(process.env.LLM_PARSING_MAX_TOKENS || '1024', 10),
    timeoutMs: parseInt(process.env.LLM_PARSING_TIMEOUT_MS || '15000', 10),
  },
  generation: {
    temperature: parseFloat(process.env.LLM_GENERATION_TEMPERATURE || '0.3'),
    maxTokens: parseInt(process.env.LLM_GENERATION_MAX_TOKENS || '4096', 10),
    timeoutMs: parseInt(process.env.LLM_GENERATION_TIMEOUT_MS || '60000', 10),
  },
  chatbot: {
    temperature: parseFloat(process.env.LLM_CHATBOT_TEMPERATURE || '0.5'),
    maxTokens: parseInt(process.env.LLM_CHATBOT_MAX_TOKENS || '2048', 10),
    timeoutMs: parseInt(process.env.LLM_CHATBOT_TIMEOUT_MS || '30000', 10),
  },
  intent: {
    temperature: parseFloat(process.env.LLM_INTENT_TEMPERATURE || '0.3'),
    maxTokens: parseInt(process.env.LLM_INTENT_MAX_TOKENS || '256', 10),
    timeoutMs: parseInt(process.env.LLM_INTENT_TIMEOUT_MS || '10000', 10),
  },
  // Retry config
  retryCount: parseInt(process.env.LLM_RETRY_COUNT || '2', 10),
  retryBackoffBaseMs: parseInt(process.env.LLM_RETRY_BACKOFF_BASE_MS || '1000', 10),
}));

export interface LlmConfig {
  primary: {
    provider: string;
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
  fallback: {
    provider: string;
    apiKey: string;
    simpleModel: string;
    largeModel: string;
  };
  parsing: {
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
  };
  generation: {
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
  };
  chatbot: {
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
  };
  intent: {
    temperature: number;
    maxTokens: number;
    timeoutMs: number;
  };
  retryCount: number;
  retryBackoffBaseMs: number;
}
