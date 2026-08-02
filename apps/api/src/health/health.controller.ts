import { Controller, Get } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.module";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async health() {
    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      return {
        status: "ok",
        database: "up",
        queue: process.env.QUEUE_MODE ?? "memory",
        aiProvider: process.env.AI_PROVIDER ?? "mock",
        timestamp: new Date().toISOString(),
      };
    } catch {
      return {
        status: "degraded",
        database: "down",
        timestamp: new Date().toISOString(),
      };
    }
  }
}
