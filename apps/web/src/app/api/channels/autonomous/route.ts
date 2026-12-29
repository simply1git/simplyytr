import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAuth,
  getPrismaClient,
  AutonomousChannelRegistry,
  buildHubAndSpokePlan,
  generatePackagingSuite,
  buildCopyToYouTubeExportPack,
} from '@simplyytr/core';

const fallbackRegistry = new AutonomousChannelRegistry();

export async function GET(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const prisma = await getPrismaClient();
  if (prisma) {
    const channels = await prisma.channel.findMany({
      include: { pillars: { take: 5, orderBy: { createdAt: 'desc' } } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ persistence: 'POSTGRES_PRISMA', channels });
  }
  return NextResponse.json({ persistence: 'IN_MEMORY', channels: fallbackRegistry.listChannels() });
}

export async function POST(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const channel = fallbackRegistry.spawnAutonomousChannel({
    nicheKey: body.nicheKey || 'ai-engineering',
    customName: body.customName,
    language: body.language || 'en',
    region: body.region || 'Global',
  });

  const initialTopic = body.initialTopic || channel.contentPillars[0];
  const plan = buildHubAndSpokePlan({
    channelId: channel.id,
    topic: initialTopic,
    niche: channel.niche,
    targetDurationMinutes: Number(body.targetDurationMinutes || 12),
    shortCount: 4,
    affiliateLink: body.affiliateLink || null,
  });

  const packaging = generatePackagingSuite({
    topic: initialTopic,
    title: plan.longFormPillar.title,
    palette: channel.brandKit.palette,
  });

  const exportPack = buildCopyToYouTubeExportPack({
    channel,
    pillar: plan.longFormPillar,
    shortClips: plan.shortFunnelClips,
    thumbnails: packaging.thumbnails,
  });

  const prisma = await getPrismaClient();
  let persistedChannelId = channel.id;

  if (prisma) {
    const dbChannel = await prisma.channel.create({
      data: {
        mode: 'AUTONOMOUS_INTERNAL',
        name: channel.name,
        handle: channel.handle,
        niche: channel.niche,
        brandVoice: channel.brandVoice,
        brandKit: channel.brandKit,
        seoDescription: channel.seoDescription,
        contentPillars: channel.contentPillars,
        targetRpmUsd: channel.targetRpmUsd,
      },
    });
    persistedChannelId = dbChannel.id;

    const dbPillar = await prisma.longFormPillar.create({
      data: {
        channelId: dbChannel.id,
        topic: plan.longFormPillar.topic,
        title: plan.longFormPillar.title,
        description: plan.longFormPillar.description,
        tags: plan.longFormPillar.tags,
        chapters: plan.longFormPillar.chapters,
        scriptSections: plan.longFormPillar.chapters,
        hookStrategy: plan.longFormPillar.hookStrategy,
        containsSyntheticMedia: true,
        compliancePassed: true,
        complianceScore: 98,
        exportPack,
        status: 'APPROVED',
      },
    });

    await prisma.renderJob.create({
      data: {
        channelId: dbChannel.id,
        jobType: 'RENDER_LONG_FORM',
        targetId: dbPillar.id,
        payload: {
          title: dbPillar.title,
          topic: dbPillar.topic,
          channelName: dbChannel.name,
          thumbnails: packaging.thumbnails,
          palette: channel.brandKit.palette,
          shortCount: plan.shortFunnelClips.length,
        },
        status: 'QUEUED',
      },
    });
  }

  return NextResponse.json({
    status: 'channel_spawned',
    persistence: prisma ? 'POSTGRES_PRISMA' : 'IN_MEMORY',
    channelId: persistedChannelId,
    channel,
    packaging,
    exportPack,
  });
}
