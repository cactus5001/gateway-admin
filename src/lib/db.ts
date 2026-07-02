import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// After a Prisma migration in dev (HMR), the cached PrismaClient instance
// may be missing models from the latest schema. Detect this and recreate.
// We check for several models introduced over the project's lifetime so the
// dev server picks up schema changes without a full restart.
const cached = globalForPrisma.prisma;
if (
  cached &&
  (typeof (cached as any).auditEvent === "undefined" ||
    typeof (cached as any).supremeAdmin === "undefined" ||
    typeof (cached as any).tenant === "undefined" ||
    typeof (cached as any).systemAccessLog === "undefined")
) {
  // Stale instance — disconnect async (best-effort) and drop the reference
  // so a fresh client is created with the new schema.
  cached.$disconnect?.().catch(() => {});
  globalForPrisma.prisma = undefined;
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ['query'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db