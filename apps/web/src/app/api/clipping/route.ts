import { NextRequest, NextResponse } from 'next/server';
import {
  verifyAuth,
  getPrismaClient,
  rankClippingCampaigns,
  validateClipAgainstBrief,
  calculateClipNetPayout,
  summarizeClippingLedger,
} from '@simplyytr/core';

export async function GET(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const prisma = await getPrismaClient();
  if (!prisma) return NextResponse.json({ persistence: 'IN_MEMORY', campaigns: [] });

  const campaigns = await prisma.clippingCampaign.findMany({
    include: { submissions: true },
    orderBy: { createdAt: 'desc' },
  });
  return NextResponse.json({ persistence: 'POSTGRES_PRISMA', campaigns: rankClippingCampaigns(campaigns) });
}

export async function POST(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const prisma = await getPrismaClient();

  switch (body.action) {
    case 'create_campaign': {
      if (prisma) {
        const created = await prisma.clippingCampaign.create({
          data: {
            marketplace: body.marketplace || 'CONTENT_REWARDS',
            brandOrCreator: body.brandOrCreator || 'Creator',
            title: body.title || 'Paid Clipping Campaign',
            sourceVideoUrl: body.sourceVideoUrl || '',
            allowedPlatforms: body.allowedPlatforms || ['YOUTUBE_SHORTS', 'INSTAGRAM_REELS', 'TIKTOK'],
            cpmUsd: Number(body.cpmUsd || 1.5),
            platformFeePct: Number(body.platformFeePct ?? 10),
            minViewsThreshold: Number(body.minViewsThreshold || 2000),
            maxPayoutPerClipUsd: Number(body.maxPayoutPerClipUsd || 200),
            remainingBudgetUsd: Number(body.remainingBudgetUsd || 5000),
            requiredHashtags: body.requiredHashtags || [],
            requiredMention: body.requiredMention || null,
          },
        });
        return NextResponse.json({ status: 'created', campaign: created });
      }
      return NextResponse.json({ status: 'created_in_memory', campaign: body });
    }
    case 'rank_campaigns':
      return NextResponse.json({ ranked: rankClippingCampaigns(body.campaigns || []) });
    case 'validate_clip':
      return NextResponse.json({ validation: validateClipAgainstBrief({ campaign: body.campaign, clip: body.clip }) });
    case 'calculate_payout':
      return NextResponse.json({ payout: calculateClipNetPayout(body.params || {}) });
    case 'ledger_summary':
      return NextResponse.json({ ledger: summarizeClippingLedger(body.submissions || []) });
    default:
      return NextResponse.json({ error: 'Unsupported clipping action' }, { status: 400 });
  }
}
