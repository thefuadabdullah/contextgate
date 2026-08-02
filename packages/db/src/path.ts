import { resolve, isAbsolute } from "node:path";
import { existsSync, mkdirSync } from "node:fs";

/**
 * Resolve SQLite file: URLs against the monorepo root so Prisma CLI,
 * API, seed, and evals all share the same database file.
 */
export function resolveDatabaseUrl(
  raw = process.env.DATABASE_URL,
  fromDir = process.cwd(),
): string {
  if (!raw) {
    const fallback = resolve(findMonorepoRoot(fromDir), "packages/db/data/contextgate.db");
    mkdirSync(resolve(fallback, ".."), { recursive: true });
    return `file:${fallback}`;
  }
  if (!raw.startsWith("file:")) return raw;
  const pathPart = raw.slice("file:".length);
  if (isAbsolute(pathPart)) return raw;
  // Prefer monorepo canonical location for relative sqlite urls.
  const root = findMonorepoRoot(fromDir);
  const canonical = resolve(root, "packages/db/data/contextgate.db");
  mkdirSync(resolve(canonical, ".."), { recursive: true });
  return `file:${canonical}`;
}

function findMonorepoRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 8; i++) {
    if (
      existsSync(resolve(dir, "pnpm-workspace.yaml")) ||
      existsSync(resolve(dir, "PRD.md"))
    ) {
      return dir;
    }
    dir = resolve(dir, "..");
  }
  return start;
}
