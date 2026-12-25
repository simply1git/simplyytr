/**
 * SIMPLYYTR 4.0 — Live PostgreSQL / Prisma Persistence & Atomic SKIP LOCKED Queue
 *
 * Provides a safe Prisma singleton (works in Next.js hot-reload + standalone worker)
 * and atomic PostgreSQL job claiming so concurrent workers never double-render a job.
 */

let cachedPrisma = null;

export async function getPrismaClient() {
  if (cachedPrisma) return cachedPrisma;
  if (!process.env.DATABASE_URL?.trim()) {
    return null;
  }
  try {
    const mod = await import('@prisma/client');
    const PrismaClient = mod.PrismaClient || mod.default?.PrismaClient;
    if (!PrismaClient) return null;
    if (!globalThis.__simplyytrPrisma) {
      globalThis.__simplyytrPrisma = new PrismaClient();
    }
    cachedPrisma = globalThis.__simplyytrPrisma;
    return cachedPrisma;
  } catch {
    return null;
  }
}

/**
 * Atomic PostgreSQL job claim using `FOR UPDATE SKIP LOCKED`.
 * Guarantees zero duplicate processing across horizontally scaled worker containers.
 */
export async function claimNextRenderJobPg(prisma, workerId) {
  if (!prisma) return null;
  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRawUnsafe(
      `SELECT id FROM "RenderJob"
       WHERE status = 'QUEUED' AND attempts < "maxAttempts"
       ORDER BY "createdAt" ASC
       FOR UPDATE SKIP LOCKED
       LIMIT 1`
    );
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const jobId = rows[0].id;
    return tx.renderJob.update({
      where: { id: jobId },
      data: {
        status: 'LOCKED',
        lockedBy: String(workerId),
        lockedAt: new Date(),
        attempts: { increment: 1 },
      },
    });
  });
}
