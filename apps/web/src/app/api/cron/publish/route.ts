import { NextRequest } from 'next/server';
import { verifyAuth, unauthorized, prisma } from '../../lib/utils';
import { publishToYouTubeDataApi } from '../../lib/youtubePublisher';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

async function runScheduledPublishCycle(force = false) {
  const settings = await prisma.systemSettings.findUnique({ where: { id: 1 } });
  if (!settings) {
    return { status: 'skipped', reason: 'SystemSettings row not initialized', publishedCount: 0, results: [] };
  }

  // Strict safety guard: online publishing remains disabled unless explicitly enabled by operator
  if (!settings.autoPublishOnline) {
    return { status: 'skipped', reason: 'autoPublishOnline is disabled (safe default)', publishedCount: 0, results: [] };
  }

  if (!settings.autoPilotEnabled && !force) {
    return { status: 'skipped', reason: 'autoPilotEnabled is disabled', publishedCount: 0, results: [] };
  }

  const maxPerDay = Math.max(1, settings.maxUploadsPerDay || 4);
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const uploadedToday = await prisma.renderJob.count({
    where: {
      status: 'UPLOADED',
      uploadedAt: { gte: since24h },
    },
  });

  const remainingQuota = maxPerDay - uploadedToday;
  if (remainingQuota <= 0) {
    return {
      status: 'skipped',
      reason: `Daily upload limit reached (${uploadedToday}/${maxPerDay})`,
      publishedCount: 0,
      results: [],
    };
  }

  const batchSize = Math.min(remainingQuota, force ? 2 : 1);
  const readyJobs = await prisma.renderJob.findMany({
    where: {
      status: 'READY',
      videoUrl: { not: null },
    },
    orderBy: { createdAt: 'asc' },
    take: batchSize,
  });

  if (readyJobs.length === 0) {
    return { status: 'idle', reason: 'No READY jobs waiting in queue', publishedCount: 0, results: [] };
  }

  const results: Array<{ jobId: string; success: boolean; youtubeVideoId?: string; error?: string }> = [];

  for (const job of readyJobs) {
    // Atomically mark UPLOADING to prevent duplicate concurrent cron uploads
    const claim = await prisma.renderJob.updateMany({
      where: { id: job.id, status: 'READY' },
      data: { status: 'UPLOADING', statusMessage: '24/7 Cloud Scheduler uploading via YouTube Data API v3' },
    });
    if (claim.count === 0) continue;

    const pub = await publishToYouTubeDataApi({
      videoUrl: job.videoUrl!,
      thumbnailUrl: job.thumbnailUrl || undefined,
      title: job.generatedTitle || `${job.topic} #shorts`,
      description: job.generatedDescription || `${job.topic} #shorts`,
      tags: job.generatedTags || ['shorts'],
      pinnedCommentText: job.pinnedCommentText || undefined,
      privacyStatus: 'public',
    });

    if (pub.success && pub.youtubeVideoId) {
      await prisma.renderJob.update({
        where: { id: job.id },
        data: {
          status: 'UPLOADED',
          publishedYoutubeId: pub.youtubeVideoId,
          uploadedAt: new Date(),
          error: null,
          statusMessage: `Uploaded to YouTube (${pub.youtubeVideoId})`,
        },
      });
      results.push({ jobId: job.id, success: true, youtubeVideoId: pub.youtubeVideoId });
    } else {
      const nextAttempts = (job.attempts || 0) + 1;
      await prisma.renderJob.update({
        where: { id: job.id },
        data: {
          status: nextAttempts >= 3 ? 'FAILED' : 'READY',
          attempts: nextAttempts,
          error: pub.error || 'Scheduled upload failed',
          statusMessage: `Upload attempt ${nextAttempts}/3 failed`,
        },
      });
      results.push({ jobId: job.id, success: false, error: pub.error });
    }
  }

  return {
    status: 'completed',
    publishedCount: results.filter((r) => r.success).length,
    results,
  };
}

export async function GET(request: NextRequest) {
  if (!verifyAuth(request)) return unauthorized();
  try {
    const summary = await runScheduledPublishCycle(false);
    return Response.json(summary);
  } catch (err: any) {
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!verifyAuth(request)) return unauthorized();
  try {
    const body = await request.json().catch(() => ({}));
    const summary = await runScheduledPublishCycle(Boolean(body?.force));
    return Response.json(summary);
  } catch (err: any) {
    return Response.json({ error: String(err?.message || err) }, { status: 500 });
  }
}
