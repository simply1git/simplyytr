import { NextRequest, NextResponse } from 'next/server';
import {
  verifyTelegramMiniAppInitData,
  createSignedSessionToken,
  SESSION_COOKIE_NAME,
} from '@simplyytr/core';

export async function POST(request: NextRequest) {
  const { initData } = await request.json().catch(() => ({}));
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const allowedOperatorId = process.env.TELEGRAM_OPERATOR_CHAT_ID?.trim();

  const check = verifyTelegramMiniAppInitData(initData, botToken);
  if (!check.valid || !check.user) {
    return NextResponse.json({ authenticated: false, reason: check.reason }, { status: 401 });
  }
  if (allowedOperatorId && String(check.user.id) !== allowedOperatorId) {
    return NextResponse.json({ authenticated: false, reason: 'UNAUTHORIZED_TELEGRAM_USER' }, { status: 403 });
  }

  const token = createSignedSessionToken({
    userId: `tg:${check.user.id}`,
    email: check.user.username || `tg-${check.user.id}`,
    role: 'OPERATOR',
  });
  const res = NextResponse.json({ authenticated: true, user: check.user });
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'none',
    secure: true,
    path: '/',
    maxAge: 60 * 60 * 24,
  });
  return res;
}
