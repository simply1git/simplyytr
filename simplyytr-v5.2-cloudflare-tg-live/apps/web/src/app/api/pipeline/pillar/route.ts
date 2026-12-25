import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, buildHubAndSpokePlan, auditContentPackage } from '@simplyytr/core';

export async function POST(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  if (!body.topic || !body.channelId) {
    return NextResponse.json({ error: 'channelId and topic are required' }, { status: 400 });
  }

  const plan = buildHubAndSpokePlan({
    channelId: body.channelId,
    topic: body.topic,
    niche: body.niche,
    hookStrategy: body.hookStrategy,
    targetDurationMinutes: Number(body.targetDurationMinutes || 12),
    shortCount: Number(body.shortCount || 4),
    affiliateLink: body.affiliateLink || null,
  });

  const combinedScript = plan.longFormPillar.chapters.map((c: any) => c.narration).join(' ');
  const compliance = auditContentPackage({
    script: combinedScript,
    description: plan.longFormPillar.description,
    affiliateLink: body.affiliateLink || undefined,
    sourceType: 'ORIGINAL',
    usesAiVoice: true,
  });

  return NextResponse.json({
    status: compliance.passed ? 'queued_for_approval' : 'compliance_blocked',
    compliance,
    plan,
  });
}
