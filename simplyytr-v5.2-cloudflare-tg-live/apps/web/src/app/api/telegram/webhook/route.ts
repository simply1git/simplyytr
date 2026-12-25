import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqualStr } from '@simplyytr/core';

/**
 * Telegram Bot Webhook Endpoint
 * Verifies X-Telegram-Bot-Api-Secret-Token and processes inline operator approval callbacks.
 */
export async function POST(request: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  const providedSecret = request.headers.get('x-telegram-bot-api-secret-token')?.trim();

  if (!expectedSecret || !providedSecret || !timingSafeEqualStr(providedSecret, expectedSecret)) {
    return NextResponse.json({ error: 'Invalid Telegram webhook secret' }, { status: 401 });
  }

  const update = await request.json().catch(() => ({}));
  const callbackData: string = update?.callback_query?.data || '';
  const fromId = String(update?.callback_query?.from?.id || '');
  const allowedOperator = process.env.TELEGRAM_OPERATOR_CHAT_ID?.trim();

  if (allowedOperator && fromId && fromId !== allowedOperator) {
    return NextResponse.json({ ok: false, reason: 'UNAUTHORIZED_OPERATOR' }, { status: 403 });
  }

  if (callbackData.startsWith('approve:')) {
    const pillarId = callbackData.slice('approve:'.length);
    return NextResponse.json({ ok: true, action: 'APPROVED', pillarId });
  }
  if (callbackData.startsWith('reject:')) {
    const pillarId = callbackData.slice('reject:'.length);
    return NextResponse.json({ ok: true, action: 'REJECTED', pillarId });
  }

  return NextResponse.json({ ok: true, ignored: true });
}
