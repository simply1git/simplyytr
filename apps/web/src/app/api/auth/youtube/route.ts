import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { verifyAuth, REQUIRED_ANALYTICS_SCOPE } from '@simplyytr/core';

const OAUTH_STATE_COOKIE = 'simplyytr_yt_oauth_state';

export async function GET(request: NextRequest) {
  const auth = verifyAuth(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: 'Authentication required to connect a YouTube channel.' }, { status: 401 });
  }

  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  const origin = (process.env.APP_PUBLIC_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, '');
  const redirectUri = `${origin}/api/auth/youtube/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.json({ error: 'YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET not configured.' }, { status: 400 });
  }

  const state = crypto.randomBytes(24).toString('hex');
  const scopes = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.readonly',
    REQUIRED_ANALYTICS_SCOPE,
  ].join(' ');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  res.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https://'),
    path: '/',
    maxAge: 600,
  });
  return res;
}
