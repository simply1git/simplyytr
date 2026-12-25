import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, generateChannelBlueprint, listSupportedNiches } from '@simplyytr/core';

export async function GET(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ niches: listSupportedNiches() });
}

export async function POST(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const blueprint = generateChannelBlueprint({
    nicheKey: body.nicheKey,
    customName: body.customName,
    language: body.language || 'en',
    region: body.region || 'Global',
  });

  return NextResponse.json({ status: 'created', blueprint });
}
