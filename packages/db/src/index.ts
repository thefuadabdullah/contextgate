import { PrismaClient } from "@prisma/client";
import { resolveDatabaseUrl } from "./path";

export * from "@prisma/client";
export { resolveDatabaseUrl } from "./path";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function createPrismaClient(databaseUrl?: string): PrismaClient {
  const url = resolveDatabaseUrl(databaseUrl ?? process.env.DATABASE_URL);
  process.env.DATABASE_URL = url;
  return new PrismaClient({
    datasources: { db: { url } },
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export function parseEmbedding(embeddingJson: string): number[] {
  const parsed = JSON.parse(embeddingJson) as number[];
  if (!Array.isArray(parsed)) {
    throw new Error("Invalid embedding payload");
  }
  return parsed;
}

export function serializeEmbedding(values: number[]): string {
  return JSON.stringify(values);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? 0;
    const bv = b[i] ?? 0;
    dot += av * bv;
    na += av * av;
    nb += bv * bv;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}
