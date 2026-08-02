import { Global, Injectable, Module, OnModuleDestroy } from "@nestjs/common";
import { createPrismaClient, type PrismaClient } from "@contextgate/db";

@Injectable()
export class PrismaService implements OnModuleDestroy {
  readonly client: PrismaClient;

  constructor() {
    this.client = createPrismaClient(process.env.DATABASE_URL);
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
