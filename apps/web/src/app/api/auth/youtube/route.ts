import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'simplyytr_yt_oauth_state';

/**
 * GET /api/auth/youtube
 * Redirects to Google OAuth 2.0 consent screen with offline access (refresh_token)
 * so the platform can upload 24/7 without manual laptop intervention.
 */
export async function GET(request: NextRequest) {
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  const origin = process.env.APP_PUBLIC_URL?.trim() || new URL(request.url).origin;
  const redirectUri = `${origin.replace(/\/+$/, '')}/api/auth/youtube/callback`;

  if (!clientId || !clientSecret) {
    return NextResponse.json(
      {
        status: 'unconfigured',
        message: 'Google OAuth 2.0 client credentials are not configured yet.',
        requiredEnvVars: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'],
        authorizedRedirectUri: redirectUri,
        scopes: [
          'https://www.googleapis.com/auth/youtube.upload',
          'https://www.googleapis.com/auth/youtube.readonly',
        ],
      },
      { status: 400 }
    );
  }

  const state = crypto.randomBytes(24).toString('hex');
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  const response = NextResponse.redirect(authUrl);
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https://'),
    path: '/',
    maxAge: 600,
  });

  return response;
}
