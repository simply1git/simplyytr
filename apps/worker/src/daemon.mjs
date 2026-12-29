/**
 * SIMPLYYTR 4.0 — Full End-to-End 24/7 Production Worker Daemon
 *
 * Pipeline per claimed RenderJob (claimed atomically via PostgreSQL SKIP LOCKED or API):
 *  1. RENDER_LONG_FORM / RENDER_SHORT_FUNNEL:
 *     - Runs `audio_aligner.py` (Edge-TTS + faster-whisper 30fps word timestamps -> remotion_props.json)
 *     - Runs `broll_fetcher.py` (Pexels royalty-free B-roll metadata)
 *     - Renders via Remotion CLI (when `@simplyytr/remotion-studio` is installed) or FFmpeg fallback
 *     - Generates 3x 1280x720 Test & Compare PNG thumbnails via Imagen 3 / FFmpeg Studio Card
 *     - Notifies operator in Telegram with interactive Approve / Reject card
 *  2. RENDER_CLIP_BOUNTY:
 *     - Cuts exact 9:16 vertical MP4 from creator-authorized source video via `render_engine.py --mode clip_bounty`
 */

import { spawn } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import {
  getPrismaClient,
  claimNextRenderJobPg,
  generateAllThumbnailPngs,
  sendOperatorApprovalCard,
} from '@simplyytr/core';

const API_URL = (process.env.WORKER_API_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const SECRET = (process.env.PIPELINE_SECRET || '').trim();
const POLL_MS = Number(process.env.WORKER_POLL_MS || 10000);
const PYTHON_BIN = process.env.PYTHON_BIN || 'python3';
const DATA_DIR = process.env.DATA_DIR || '/app/data';
const WORKER_ID = `worker-${process.pid}`;
const IS_ONCE = process.argv.includes('--once');

const MEDIA_DIR = path.resolve(process.cwd(), 'apps/worker/src/media');
const RENDER_SCRIPT = path.join(MEDIA_DIR, 'render_engine.py');
const ALIGN_SCRIPT = path.join(MEDIA_DIR, 'audio_aligner.py');
const BROLL_SCRIPT = path.join(MEDIA_DIR, 'broll_fetcher.py');

export function runScript(bin, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => (stdout += c.toString()));
    child.stderr.on('data', (c) => (stderr += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
      else reject(new Error(`${bin} exited ${code}: ${stderr || stdout}`));
    });
  });
}

async function processJob(job, prisma) {
  const outDir = path.join(DATA_DIR, 'renders', job.id);
  const payload = job.payload || {};

  if (job.jobType === 'RENDER_CLIP_BOUNTY') {
    const res = await runScript(PYTHON_BIN, [
      RENDER_SCRIPT,
      '--mode',
      'clip_bounty',
      '--job-id',
      job.id,
      '--source-video',
      String(payload.sourceVideoPath || ''),
      '--start-sec',
      String(payload.startSec || 0),
      '--end-sec',
      String(payload.endSec || 30),
      '--out-dir',
      outDir,
    ]);
    const parsed = JSON.parse(res.stdout);
    if (prisma) {
      await prisma.renderJob.update({ where: { id: job.id }, data: { status: 'COMPLETED' } });
    }
    return parsed;
  }

  // 1. TTS Narration + 30fps Word Alignment -> remotion_props.json
  const scriptText = String(payload.script || payload.title || 'SIMPLYYTR deep dive breakdown.');
  await runScript(PYTHON_BIN, [
    ALIGN_SCRIPT,
    '--script',
    scriptText,
    '--job-id',
    job.id,
    '--out-dir',
    outDir,
  ]);

  // 2. Licensed B-Roll Search
  await runScript(PYTHON_BIN, [
    BROLL_SCRIPT,
    '--query',
    String(payload.topic || payload.title || 'technology'),
    '--orientation',
    job.jobType === 'RENDER_LONG_FORM' ? 'landscape' : 'portrait',
  ]);

  // 3. Render Video (FFmpeg or Remotion CLI)
  const mode = job.jobType === 'RENDER_LONG_FORM' ? 'long_form' : 'short_funnel';
  const renderRes = await runScript(PYTHON_BIN, [
    RENDER_SCRIPT,
    '--mode',
    mode,
    '--job-id',
    job.id,
    '--title',
    String(payload.title || 'Untitled'),
    '--out-dir',
    outDir,
  ]);

  // 4. Generate 3x 1280x720 Test & Compare PNG Thumbnails for Long-Form Pillars
  if (job.jobType === 'RENDER_LONG_FORM' && Array.isArray(payload.thumbnails) && payload.thumbnails.length > 0) {
    await generateAllThumbnailPngs({
      thumbnails: payload.thumbnails,
      outDir: path.join(outDir, 'thumbnails'),
      palette: payload.palette,
    });
  }

  if (prisma) {
    await prisma.renderJob.update({ where: { id: job.id }, data: { status: 'COMPLETED' } });
  }

  // 5. Notify Telegram Operator with Approve / Reject Card
  await sendOperatorApprovalCard({
    pillarId: job.targetId,
    channelName: payload.channelName || job.channelId,
    title: payload.title || 'New Rendered Video',
    originalityScore: payload.originalityScore || 95,
    shortCount: payload.shortCount || 4,
    miniAppUrl: process.env.APP_PUBLIC_URL ? `${process.env.APP_PUBLIC_URL}/tma` : undefined,
  });

  return JSON.parse(renderRes.stdout);
}

async function tick() {
  const prisma = await getPrismaClient();
  let job = null;

  if (prisma) {
    job = await claimNextRenderJobPg(prisma, WORKER_ID);
  } else if (SECRET) {
    const res = await fetch(`${API_URL}/api/pipeline/jobs?claim=1`, {
      headers: { Authorization: `Bearer ${SECRET}` },
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      job = data.job || null;
    }
  }

  if (!job) return;
  console.log(`[Worker ${WORKER_ID}] Processing ${job.jobType} (${job.id})`);
  try {
    await processJob(job, prisma);
    console.log(`[Worker ${WORKER_ID}] Completed ${job.id}`);
  } catch (err) {
    console.error(`[Worker ${WORKER_ID}] Failed ${job.id}:`, err.message);
    if (prisma) {
      await prisma.renderJob.update({
        where: { id: job.id },
        data: { status: job.attempts >= job.maxAttempts ? 'FAILED' : 'QUEUED', error: err.message },
      });
    }
  }
}

async function main() {
  if (!SECRET && !process.env.DATABASE_URL) {
    console.error('[Worker] FATAL: Configure DATABASE_URL or PIPELINE_SECRET. Exiting fail-closed.');
    process.exit(1);
  }
  console.log(`[SIMPLYYTR 4.0 Worker] ID=${WORKER_ID} Poll=${POLL_MS}ms Once=${IS_ONCE}`);
  if (IS_ONCE) {
    await tick();
    return;
  }
  while (true) {
    await tick();
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
