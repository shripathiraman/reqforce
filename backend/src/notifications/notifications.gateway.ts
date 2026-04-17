import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

/**
 * Notifications WebSocket Gateway
 *
 * Socket.IO gateway for real-time notification delivery (per backend.md Section 2).
 * Clients connect and authenticate, then receive push notifications.
 */
@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(NotificationsGateway.name);
  private readonly userSocketMap = new Map<string, Set<string>>();

  handleConnection(client: Socket): void {
    this.logger.debug(`Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket): void {
    // Remove from user-socket mapping
    for (const [userId, sockets] of this.userSocketMap.entries()) {
      sockets.delete(client.id);
      if (sockets.size === 0) {
        this.userSocketMap.delete(userId);
      }
    }
    this.logger.debug(`Client disconnected: ${client.id}`);
  }

  /**
   * Client subscribes to notifications for their user ID.
   */
  @SubscribeMessage('subscribe')
  handleSubscribe(client: Socket, payload: { userId: string }): void {
    const { userId } = payload;
    if (!this.userSocketMap.has(userId)) {
      this.userSocketMap.set(userId, new Set());
    }
    this.userSocketMap.get(userId)!.add(client.id);

    client.join(`user:${userId}`);
    this.logger.debug(`User ${userId} subscribed on socket ${client.id}`);
  }

  /**
   * Push a notification to a specific user via WebSocket.
   */
  sendToUser(userId: string, notification: any): void {
    this.server.to(`user:${userId}`).emit('notification', notification);
    this.logger.debug(`Notification pushed to user ${userId}`);
  }

  /**
   * Push a notification to all connected users.
   */
  broadcast(notification: any): void {
    this.server.emit('notification', notification);
  }

  /**
   * Get the count of active WebSocket connections.
   */
  getActiveConnectionCount(): number {
    let count = 0;
    for (const sockets of this.userSocketMap.values()) {
      count += sockets.size;
    }
    return count;
  }
}
