import { IsString, MinLength, IsOptional, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Send Message DTO
 *
 * Used for sending a message to the chatbot (POST /api/v1/chatbot/sessions/:id/messages).
 */
export class SendMessageDto {
  @ApiProperty({
    example: 'Generate test cases for the login feature',
    description: 'User message content',
  })
  @IsString()
  @MinLength(1)
  message!: string;
}

/**
 * Create Session DTO
 */
export class CreateSessionDto {
  @ApiPropertyOptional({ example: 'Login Feature Testing', description: 'Session title' })
  @IsOptional()
  @IsString()
  title?: string;
}
