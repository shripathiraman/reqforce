import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatbotController } from './chatbot.controller';
import { ChatbotService } from './chatbot.service';
import { ChatbotGateway } from './chatbot.gateway';
import { IntentClassifierService } from './intent-classifier.service';
import { JiraMcpAdapter } from './mcp/jira-mcp.adapter';
import { ConfluenceMcpAdapter } from './mcp/confluence-mcp.adapter';
import { ChatSession } from './entities/chat-session.entity';
import { ChatMessage } from './entities/chat-message.entity';
import { LlmModule } from '../../platform/llm/llm.module';
import { JiraModule } from '../../pipeline/jira/jira.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ChatSession, ChatMessage]),
    LlmModule,
    JiraModule,
  ],
  controllers: [ChatbotController],
  providers: [
    ChatbotService,
    ChatbotGateway,
    IntentClassifierService,
    JiraMcpAdapter,
    ConfluenceMcpAdapter,
  ],
  exports: [ChatbotService],
})
export class ChatbotModule {}
