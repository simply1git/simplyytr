import { NextRequest, NextResponse } from 'next/server';
import { prisma, getCookieValue } from '../../../lib/utils';

export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'simplyytr_yt_oauth_state';

/**
 * GET /api/auth/youtube/callback
 * Verifies anti-CSRF OAuth state cookie, exchanges code for access & refresh tokens,
 * reads the authenticated channel metadata, and stores it in PostgreSQL Channel table.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');

  if (oauthError) {
    return NextResponse.json({ status: 'error', error: `OAuth denied: ${oauthError}` }, { status: 400 });
  }

  const expectedState = getCookieValue(request.headers.get('cookie'), OAUTH_STATE_COOKIE);
  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.json({ status: 'error', error: 'Invalid or expired OAuth state parameter' }, { status: 403 });
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return NextResponse.json({ status: 'error', error: 'YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET missing' }, { status: 500 });
  }

  const publicOrigin = (process.env.APP_PUBLIC_URL?.trim() || origin).replace(/\/+$/, '');
  const redirectUri = `${publicOrigin}/api/auth/youtube/callback`;

  try {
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

    if (!tokenRes.ok) {
      const txt = await tokenRes.text();
      return NextResponse.json({ status: 'error', error: `Token exchange failed: ${txt}` }, { status: 502 });
    }

    const tokenData = await tokenRes.json();
    const accessToken: string | undefined = tokenData.access_token;
    const refreshToken: string | undefined = tokenData.refresh_token;

    if (!accessToken) {
      return NextResponse.json({ status: 'error', error: 'Google did not return an access_token' }, { status: 502 });
    }

    // Fetch channel profile metadata using the newly issued token
    let youtubeId = `yt_default_${Date.now()}`;
    let channelTitle = 'Connected YouTube Channel';
    try {
      const chanRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (chanRes.ok) {
        const chanData = await chanRes.json();
        const first = chanData.items?.[0];
        if (first?.id) youtubeId = first.id;
        if (first?.snippet?.title) channelTitle = first.snippet.title;
      }
    } catch {
      // Non-fatal fallback
    }

    await prisma.channel.upsert({
      where: { youtubeId },
      create: {
        youtubeId,
        name: channelTitle,
        accessToken,
        refreshToken: refreshToken || null,
      },
      update: {
        name: channelTitle,
        accessToken,
        ...(refreshToken ? { refreshToken } : {}),
      },
    });

    const redirectOut = new URL('/', publicOrigin);
    redirectOut.searchParams.set('youtube_connected', '1');
    redirectOut.searchParams.set('channel', channelTitle);

    const response = NextResponse.redirect(redirectOut.toString());
    response.cookies.delete(OAUTH_STATE_COOKIE);
    return response;
  } catch (err: any) {
    return NextResponse.json({ status: 'error', error: String(err?.message || err) }, { status: 500 });
  }
}
