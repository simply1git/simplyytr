import { NextRequest, NextResponse } from 'next/server';
import {
  verifyPassword,
  createSignedSessionToken,
  SESSION_COOKIE_NAME,
} from '@simplyytr/core';

export async function POST(request: NextRequest) {
  const { email, password } = await request.json().catch(() => ({}));
  const adminEmail = process.env.ADMIN_EMAIL?.trim();
  const adminHash = process.env.ADMIN_PASSWORD_HASH?.trim();

  if (!adminEmail || !adminHash) {
    return NextResponse.json({ error: 'Operator auth credentials not configured on server.' }, { status: 503 });
  }
  if (!email || !password || email.trim().toLowerCase() !== adminEmail.toLowerCase() || !verifyPassword(password, adminHash)) {
    return NextResponse.json({ error: 'Invalid credentials' }, { status: 401 });
  }

  const token = createSignedSessionToken({ userId: 'operator-1', email: adminEmail, role: 'ADMIN' });
  const res = NextResponse.json({ authenticated: true, email: adminEmail });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
}
