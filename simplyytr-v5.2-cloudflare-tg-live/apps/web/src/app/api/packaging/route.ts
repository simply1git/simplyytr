import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, detectOutlierTopics, generatePackagingSuite } from '@simplyytr/core';

export async function POST(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const outliers = Array.isArray(body.candidates) ? detectOutlierTopics(body.candidates) : [];
  const packaging = body.topic
    ? generatePackagingSuite({ topic: body.topic, title: body.title, palette: body.palette })
    : null;

  return NextResponse.json({ outliers, packaging });
}
