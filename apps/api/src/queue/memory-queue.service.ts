import { Injectable, OnModuleInit } from "@nestjs/common";

type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

/**
 * In-memory queue used when Redis/BullMQ is unavailable.
 * Swap QUEUE_MODE=redis + BullMQ worker for production.
 */
@Injectable()
export class MemoryQueueService implements OnModuleInit {
  private handlers = new Map<string, JobHandler>();

  onModuleInit() {
    // Handlers register themselves via register().
  }

  register(name: string, handler: JobHandler) {
    this.handlers.set(name, handler);
  }

  enqueue(name: string, payload: Record<string, unknown>) {
    const handler = this.handlers.get(name);
    if (!handler) {
      console.warn(`No handler for queue job ${name}`);
      return;
    }
    setImmediate(() => {
      handler(payload).catch((err) => {
        console.error(`Queue job ${name} failed`, err);
      });
    });
  }
}
