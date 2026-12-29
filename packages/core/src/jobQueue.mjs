import crypto from 'node:crypto';

/**
 * SIMPLYYTR 3.0 — Atomic Async Job Queue
 * Replaces blocking execFileSync() calls inside Next.js API routes.
 * Supports pluggable persistence (Prisma PostgreSQL SKIP LOCKED in prod, in-memory for tests).
 */
export class AsyncJobQueue {
  constructor() {
    this.jobs = [];
  }

  enqueue({ channelId, jobType, targetId, payload = {}, maxAttempts = 3 }) {
    if (!channelId || !jobType || !targetId) {
      throw new Error('channelId, jobType, and targetId are required to enqueue a job.');
    }
    const job = {
      id: `job_${crypto.randomBytes(8).toString('hex')}`,
      channelId,
      jobType,
      targetId,
      payload,
      status: 'QUEUED',
      lockedBy: null,
      lockedAt: null,
      attempts: 0,
      maxAttempts,
      error: null,
      createdAt: new Date().toISOString(),
    };
    this.jobs.push(job);
    return job;
  }

  /**
   * Atomically claims the next QUEUED job for a worker ID (mirrors PostgreSQL FOR UPDATE SKIP LOCKED).
   */
  claimNext(workerId) {
    const next = this.jobs.find((j) => j.status === 'QUEUED');
    if (!next) return null;
    next.status = 'LOCKED';
    next.lockedBy = workerId;
    next.lockedAt = new Date().toISOString();
    next.attempts += 1;
    return next;
  }

  complete(jobId, result = {}) {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);
    job.status = 'COMPLETED';
    job.result = result;
    job.error = null;
    return job;
  }

  fail(jobId, errorMessage) {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) throw new Error(`Job not found: ${jobId}`);
    job.error = String(errorMessage);
    job.status = job.attempts >= job.maxAttempts ? 'FAILED' : 'QUEUED';
    job.lockedBy = null;
    return job;
  }

  list(filter = {}) {
    return this.jobs.filter((j) => {
      if (filter.channelId && j.channelId !== filter.channelId) return false;
      if (filter.status && j.status !== filter.status) return false;
      return true;
    });
  }
}
