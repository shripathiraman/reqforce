import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FeedbackDto } from './feedback.dto';

export class ChatSessionResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  userId!: string;

  @ApiProperty({ example: 'Login Feature Testing' })
  title!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;

  @ApiProperty({ example: '2026-04-16T15:30:00.000Z' })
  updatedAt!: Date;
}

export class ChatMessageResponseDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  id!: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  sessionId!: string;

  @ApiProperty({ example: 'user', enum: ['user', 'assistant', 'system', 'tool'] })
  role!: string;

  @ApiProperty({ example: 'Generate test cases for the login feature' })
  content!: string;

  @ApiPropertyOptional({ example: 'action', enum: ['query', 'action', 'jira', 'general'], nullable: true })
  intent!: string | null;

  @ApiPropertyOptional({
    example: [{ name: 'search_tickets', arguments: { query: 'login' } }],
    nullable: true,
    description: 'MCP tool calls made during this message',
  })
  toolCalls!: Record<string, any>[] | null;

  @ApiProperty({ example: 245, description: 'LLM tokens consumed for this message' })
  tokensUsed!: number;

  @ApiProperty({ example: '2026-04-16T15:00:00.000Z' })
  createdAt!: Date;

  @ApiPropertyOptional({ example: 'positive', enum: ['positive', 'negative'] })
  feedbackRating!: string | null;

  @ApiPropertyOptional({ example: 'Great response!' })
  feedbackComment!: string | null;

  @ApiPropertyOptional({ example: '2026-04-16T15:05:00.000Z' })
  feedbackGivenAt!: Date | null;
}

export class ChatAssistantResponseDto {
  @ApiProperty({ type: ChatMessageResponseDto, description: 'The user message saved' })
  userMessage!: ChatMessageResponseDto;

  @ApiProperty({ type: ChatMessageResponseDto, description: 'The assistant reply' })
  assistantMessage!: ChatMessageResponseDto;
}
