import { Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { Server } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: '*',
    credentials: true,
  },
})
export class EvaluationGateway {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(EvaluationGateway.name);

  emitQueued(payload: { runId: string; testCaseCount: number }) {
    this.server.emit('evaluation:queued', payload);
    this.logger.debug(`Evaluation queued: ${payload.runId}`);
  }

  emitProgress(payload: { runId: string; completed: number; total: number }) {
    this.server.emit('evaluation:progress', payload);
  }

  emitCompleted(payload: {
    runId: string;
    averageScore: number;
    passedCount: number;
    failedCount: number;
    actualCostEuro: number;
  }) {
    this.server.emit('evaluation:completed', payload);
  }

  emitFailed(payload: { runId: string; error: string; failedAt: string }) {
    this.server.emit('evaluation:failed', payload);
  }
}
