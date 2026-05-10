import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ChatbotService } from './chatbot.service';

/**
 * Chatbot WebSocket Gateway
 *
 * Socket.IO gateway for real-time chat messaging (per backend.md Section 2).
 * Supports streaming responses and typing indicators.
 */
@WebSocketGateway({
  namespace: '/chatbot',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class ChatbotGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ChatbotGateway.name);

  constructor(private readonly chatbotService: ChatbotService) {}

  handleConnection(client: Socket): void {
    this.logger.debug(`Chatbot client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    this.logger.debug(`Chatbot client disconnected: ${client.id}`);
  }

  /**
   * Handle incoming chat message via WebSocket.
   * Emits 'typing' event during processing, then 'message' with response.
   */
  @SubscribeMessage('sendMessage')
  async handleMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    data: {
      sessionId: string;
      userId: string;
      userRole: string;
      message: string;
    },
  ): Promise<void> {
    const { sessionId, userId, userRole, message } = data;

    // Emit typing indicator
    client.emit('typing', { sessionId, isTyping: true });

    try {
      const response = await this.chatbotService.sendMessage(
        sessionId,
        userId,
        userRole,
        message,
      );

      // Stop typing, send response
      client.emit('typing', { sessionId, isTyping: false });
      client.emit('message', {
        sessionId,
        message: response,
      });
    } catch (error: any) {
      client.emit('typing', { sessionId, isTyping: false });
      client.emit('error', {
        sessionId,
        error: error.message,
      });

      this.logger.error(`Chat message handling failed: ${error.message}`);
    }
  }

  /**
   * Join a chat session room for real-time updates.
   */
  @SubscribeMessage('joinSession')
  handleJoinSession(
    @ConnectedSocket() client: Socket,
    @MessageBody() data: { sessionId: string },
  ): void {
    client.join(`chat:${data.sessionId}`);
    this.logger.debug(`Client ${client.id} joined chat session ${data.sessionId}`);
  }
}
