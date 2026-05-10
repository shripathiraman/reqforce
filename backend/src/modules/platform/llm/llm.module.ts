import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LlmService } from './llm.service';
import { LlmCacheService } from './llm-cache.service';
import { OpenAIProvider } from './providers/openai.provider';
import { GroqProvider } from './providers/groq.provider';
import { GoogleProvider } from './providers/google.provider';
import { TokenTrackerService } from './token-tracker.service';
import { BudgetManagerService } from './budget-manager.service';
import { TokenUsage } from './entities/token-usage.entity';
import { SettingsModule } from '../settings/settings.module';
import { LangfuseModule } from '../../../infrastructure/langfuse/langfuse.module';
import { forwardRef } from '@nestjs/common';
import { User } from '../../../modules/identity/users/entities/user.entity';

/**
 * LLM Module
 *
 * Wires provider API keys dynamically from the primary/fallback config.
 * If a provider is used as primary, it gets PRIMARY_API_KEY.
 * If it's used as fallback, it gets FALLBACK_API_KEY.
 * If a provider is used as both (primary === fallback), primary key is used.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([TokenUsage, User]),
    ConfigModule,
    forwardRef(() => SettingsModule),
    LangfuseModule,
  ],
  providers: [
    // Inject the correct API key for OpenAI based on its role (primary or fallback)
    {
      provide: 'OPENAI_API_KEY',
      useFactory: (configService: ConfigService) => {
        const primaryProvider = configService.get<string>('llm.primary.provider');
        const fallbackProvider = configService.get<string>('llm.fallback.provider');
        if (primaryProvider === 'openai') {
          return configService.get<string>('llm.primary.apiKey', '');
        }
        if (fallbackProvider === 'openai') {
          return configService.get<string>('llm.fallback.apiKey', '');
        }
        return '';
      },
      inject: [ConfigService],
    },
    // Inject the correct API key for Groq based on its role (primary or fallback)
    {
      provide: 'GROQ_API_KEY',
      useFactory: (configService: ConfigService) => {
        const primaryProvider = configService.get<string>('llm.primary.provider');
        const fallbackProvider = configService.get<string>('llm.fallback.provider');
        if (primaryProvider === 'groq') {
          return configService.get<string>('llm.primary.apiKey', '');
        }
        if (fallbackProvider === 'groq') {
          return configService.get<string>('llm.fallback.apiKey', '');
        }
        return '';
      },
      inject: [ConfigService],
    },
    // Inject the correct API key for Google based on its role (primary or fallback)
    {
      provide: 'GOOGLE_API_KEY',
      useFactory: (configService: ConfigService) => {
        const primaryProvider = configService.get<string>('llm.primary.provider');
        const fallbackProvider = configService.get<string>('llm.fallback.provider');
        if (primaryProvider === 'google' || primaryProvider === 'gemini') {
          return configService.get<string>('llm.primary.apiKey', '');
        }
        if (fallbackProvider === 'google' || fallbackProvider === 'gemini') {
          return configService.get<string>('llm.fallback.apiKey', '');
        }
        return '';
      },
      inject: [ConfigService],
    },
    LlmService,
    LlmCacheService,
    OpenAIProvider,
    GroqProvider,
    GoogleProvider,
    TokenTrackerService,
    BudgetManagerService,
  ],
  exports: [
    LlmService,
    LlmCacheService,
    TokenTrackerService,
    BudgetManagerService,
    OpenAIProvider,
    GroqProvider,
    GoogleProvider,
    LangfuseModule,
  ],
})
export class LlmModule {}
