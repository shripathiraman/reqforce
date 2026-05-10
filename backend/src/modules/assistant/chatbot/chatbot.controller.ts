import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { ChatbotService } from './chatbot.service';
import { SendMessageDto, CreateSessionDto } from './dto/chat-message.dto';
import { FeedbackDto } from './dto/feedback.dto';
import { ChatSessionResponseDto, ChatMessageResponseDto, ChatAssistantResponseDto } from './dto/chatbot-response.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

/**
 * Chatbot Controller
 *
 * REST endpoints for the AI chatbot (per backend.md Section 3.10).
 * Also supports WebSocket via ChatbotGateway for real-time messaging.
 */
@ApiTags('chatbot')
@ApiBearerAuth('bearer')
@Controller('chatbot')
@UseGuards(JwtAuthGuard)
export class ChatbotController {
  constructor(private readonly chatbotService: ChatbotService) {}

  /**
   * POST /api/v1/chatbot/sessions — Create new chat session
   */
  @Post('sessions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new chat session', description: 'Creates a new conversational session for the authenticated user. Optionally set a title; defaults to "New Chat".' })
  @ApiBody({ type: CreateSessionDto })
  @ApiResponse({ status: 201, description: 'Session created', type: ChatSessionResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async createSession(
    @Body() dto: CreateSessionDto,
    @CurrentUser() user: any,
  ) {
    return this.chatbotService.createSession(user.sub, user.tenantId, dto.title);
  }

  /**
   * GET /api/v1/chatbot/sessions — List user's chat sessions
   */
  @Get('sessions')
  @ApiOperation({ summary: 'List chat sessions', description: 'Returns all active chat sessions for the authenticated user, sorted by most recently updated.' })
  @ApiResponse({ status: 200, description: 'List of chat sessions', type: [ChatSessionResponseDto] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getSessions(@CurrentUser('sub') userId: string) {
    return this.chatbotService.getSessions(userId);
  }

  /**
   * GET /api/v1/chatbot/sessions/:id — Get session details
   */
  @Get('sessions/:id')
  @ApiOperation({ summary: 'Get chat session details', description: 'Returns session metadata including title, creation date, and context metadata.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Chat session UUID' })
  @ApiResponse({ status: 200, description: 'Session details', type: ChatSessionResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Session not found or belongs to another user' })
  async getSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chatbotService.getSession(id, userId);
  }

  /**
   * GET /api/v1/chatbot/sessions/:id/messages — Get session messages
   */
  @Get('sessions/:id/messages')
  @ApiOperation({ summary: 'Get messages for a chat session', description: 'Returns all messages in chronological order for a chat session. Includes user messages, assistant responses, system prompts, and tool call metadata.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Chat session UUID' })
  @ApiResponse({ status: 200, description: 'List of messages', type: [ChatMessageResponseDto] })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async getMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chatbotService.getSessionMessages(id, userId);
  }

  /**
   * POST /api/v1/chatbot/sessions/:id/messages — Send message (REST fallback)
   */
  @Post('sessions/:id/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Send a message to the chatbot', description: 'Sends a user message and receives an AI assistant response. The chatbot uses MCP tools to search tickets, query test cases, and perform actions. For real-time streaming, use the WebSocket gateway instead.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Chat session UUID' })
  @ApiBody({ type: SendMessageDto })
  @ApiResponse({ status: 201, description: 'Assistant response', type: ChatAssistantResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async sendMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: any,
  ) {
    return this.chatbotService.sendMessage(id, user.sub, user.role, dto.message);
  }

  /**
   * DELETE /api/v1/chatbot/sessions/:id — Delete (soft) a chat session
   */
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a chat session', description: 'Soft-deletes a chat session (sets isActive to false). Messages are preserved for audit purposes.' })
  @ApiParam({ name: 'id', type: String, format: 'uuid', description: 'Chat session UUID' })
  @ApiResponse({ status: 204, description: 'Session deleted' })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  async deleteSession(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.chatbotService.deleteSession(id, userId);
  }

  /**
   * PATCH /api/v1/chatbot/messages/:messageId/feedback — Submit feedback
   */
  @Patch('messages/:messageId/feedback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit feedback for a message', description: 'Allows users to rate an AI response as positive or negative with an optional comment.' })
  @ApiParam({ name: 'messageId', type: String, format: 'uuid', description: 'Chat message UUID' })
  @ApiBody({ type: FeedbackDto })
  @ApiResponse({ status: 200, description: 'Feedback submitted successfully', type: ChatMessageResponseDto })
  @ApiResponse({ status: 401, description: 'Missing or invalid access token' })
  @ApiResponse({ status: 404, description: 'Message not found' })
  async submitFeedback(
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: FeedbackDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chatbotService.submitFeedback(messageId, userId, dto.rating, dto.comment);
  }
}
