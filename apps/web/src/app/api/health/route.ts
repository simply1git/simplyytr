import { NextResponse } from 'next/server';
import { prisma } from '../lib/utils';
import { isR2Configured } from '../lib/r2Storage';

export const dynamic = 'force-dynamic';

/**
 * GET /api/health
 * Production health check for Docker, Railway, Render, Fly.io, and uptime monitors.
 * Exposes readiness booleans without revealing any credentials or secrets.
 */
export async function GET() {
  let dbHealthy = false;
  let autoPublishOnline = false;
  let autoPilotEnabled = false;
  let workerLastActiveAt: string | null = null;
  let connectedChannels = 0;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbHealthy = true;

    const [settings, channelCount] = await Promise.all([
      prisma.systemSettings.findUnique({ where: { id: 1 } }),
      prisma.channel.count({ where: { refreshToken: { not: null } } }),
    ]);

    autoPublishOnline = Boolean(settings?.autoPublishOnline);
    autoPilotEnabled = Boolean(settings?.autoPilotEnabled);
    workerLastActiveAt = settings?.workerLastActiveAt ? settings.workerLastActiveAt.toISOString() : null;
    connectedChannels = channelCount;
  } catch {
    dbHealthy = false;
  }

  const oauthClientConfigured = Boolean(
    process.env.YOUTUBE_CLIENT_ID?.trim() && process.env.YOUTUBE_CLIENT_SECRET?.trim()
  );
  const oauthConfigured = Boolean(
    process.env.YOUTUBE_ACCESS_TOKEN?.trim() ||
    (oauthClientConfigured && (process.env.YOUTUBE_REFRESH_TOKEN?.trim() || connectedChannels > 0))
  );

  return NextResponse.json(
    {
      status: dbHealthy ? 'ok' : 'degraded',
      db: dbHealthy ? 'connected' : 'unreachable',
      r2Configured: isR2Configured(),
      oauthClientConfigured,
      oauthConfigured,
      connectedChannels,
      autoPublishOnline,
      autoPilotEnabled,
      workerLastActiveAt,
      timestamp: new Date().toISOString(),
    },
    { status: dbHealthy ? 200 : 503 }
  );
}
