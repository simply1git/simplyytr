import { NextRequest, NextResponse } from 'next/server';
import { getCookieValue, encryptSecret, timingSafeEqualStr, getPrismaClient } from '@simplyytr/core';

const OAUTH_STATE_COOKIE = 'simplyytr_yt_oauth_state';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');

  if (oauthError) return NextResponse.json({ error: `OAuth denied: ${oauthError}` }, { status: 400 });

  const expectedState = getCookieValue(request.headers.get('cookie'), OAUTH_STATE_COOKIE);
  if (!code || !state || !expectedState || !timingSafeEqualStr(state, expectedState)) {
    return NextResponse.json({ error: 'Invalid or expired OAuth state parameter' }, { status: 403 });
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'OAuth client credentials missing' }, { status: 500 });
  }

  const publicOrigin = (process.env.APP_PUBLIC_URL?.trim() || origin).replace(/\/+$/, '');
  const redirectUri = `${publicOrigin}/api/auth/youtube/callback`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }).toString(),
  });

  if (!tokenRes.ok) return NextResponse.json({ error: 'OAuth token exchange failed' }, { status: 502 });
  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) return NextResponse.json({ error: 'Google did not return access_token' }, { status: 502 });

  const encryptedAccessToken = encryptSecret(tokenData.access_token);
  const encryptedRefreshToken = tokenData.refresh_token ? encryptSecret(tokenData.refresh_token) : null;

  const prisma = await getPrismaClient();
  if (prisma) {
    const chRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    }).catch(() => null);
    const chJson = chRes?.ok ? await chRes.json() : null;
    const ytItem = chJson?.items?.[0];
    if (ytItem?.id) {
      await prisma.channel.upsert({
        where: { youtubeId: ytItem.id },
        create: {
          mode: 'OAUTH_CONNECTED',
          youtubeId: ytItem.id,
          name: ytItem.snippet?.title || 'Connected Channel',
          handle: ytItem.snippet?.customUrl || `@${ytItem.id}`,
          niche: 'Connected',
          brandVoice: 'Original',
          brandKit: {},
          seoDescription: ytItem.snippet?.description || '',
          contentPillars: [],
          encryptedAccessToken,
          encryptedRefreshToken,
        },
        update: {
          mode: 'OAUTH_CONNECTED',
          encryptedAccessToken,
          ...(encryptedRefreshToken ? { encryptedRefreshToken } : {}),
        },
      });
    }
  }

  return NextResponse.json({
    status: 'connected',
    encryptedAtRest: true,
    persistedToPostgres: Boolean(prisma),
    hasRefreshToken: Boolean(encryptedRefreshToken),
  });
}
