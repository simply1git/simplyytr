import crypto from 'node:crypto';
import { timingSafeEqualStr } from './crypto.mjs';

/**
 * SIMPLYYTR 3.0 — Telegram Bot API 10.1 & Mini App Hub
 *
 * Supports:
 * 1. Cryptographic verification of Telegram Mini App `initData` (HMAC-SHA256 with WebAppData secret).
 * 2. Interactive Operator Approval Cards (Approve / Reject / Schedule) right inside Telegram.
 * 3. Cross-posting Short-Form teasers + YouTube Long-Form links to linked Telegram Channels/Communities
 *    to capture organic discovery from Telegram's Dec 2026 algorithmic "For You" feed.
 */

/**
 * Verifies Telegram Mini App `initData` query string per official Telegram WebApp spec.
 * Rejects tampered payloads and payloads older than `maxAgeSeconds` (default 1 hour).
 */
export function verifyTelegramMiniAppInitData(initDataRaw, botToken, maxAgeSeconds = 3600) {
  if (!initDataRaw || !botToken) {
    return { valid: false, reason: 'MISSING_INIT_DATA_OR_BOT_TOKEN' };
  }

  const params = new URLSearchParams(initDataRaw);
  const receivedHash = params.get('hash');
  if (!receivedHash) return { valid: false, reason: 'MISSING_HASH' };

  const authDate = Number(params.get('auth_date') || 0);
  if (!authDate || Math.floor(Date.now() / 1000) - authDate > maxAgeSeconds) {
    return { valid: false, reason: 'INIT_DATA_EXPIRED' };
  }

  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  if (!timingSafeEqualStr(computedHash, receivedHash)) {
    return { valid: false, reason: 'INVALID_INIT_DATA_SIGNATURE' };
  }

  let user = null;
  try {
    const userRaw = params.get('user');
    if (userRaw) user = JSON.parse(userRaw);
  } catch {
    return { valid: false, reason: 'INVALID_USER_JSON' };
  }

  return { valid: true, authDate, user };
}

/**
 * Sends an interactive approval message with inline buttons to the operator's Telegram chat.
 */
export async function sendOperatorApprovalCard({
  botToken = process.env.TELEGRAM_BOT_TOKEN,
  chatId = process.env.TELEGRAM_OPERATOR_CHAT_ID,
  pillarId,
  channelName,
  title,
  originalityScore,
  shortCount,
  miniAppUrl,
  fetchImpl = fetch,
}) {
  if (!botToken || !chatId) return { sent: false, reason: 'TELEGRAM_NOT_CONFIGURED' };

  const text = [
    `<b>SIMPLYYTR 3.0 — Ready for Approval</b>`,
    `Channel: <b>${channelName}</b>`,
    `Long-Form Pillar: ${title}`,
    `Derivative Shorts Funnel: ${shortCount} clips`,
    `Compliance & Originality Score: <b>${originalityScore}/100</b>`,
  ].join('\n');

  const keyboard = [
    [
      { text: 'Approve & Queue Render', callback_data: `approve:${pillarId}` },
      { text: 'Reject Draft', callback_data: `reject:${pillarId}` },
    ],
  ];
  if (miniAppUrl) {
    keyboard.push([{ text: 'Open Studio Mini App', web_app: { url: miniAppUrl } }]);
  }

  const res = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: keyboard },
    }),
  });

  if (!res.ok) {
    return { sent: false, reason: `HTTP_${res.status}` };
  }
  const data = await res.json();
  return { sent: Boolean(data.ok), messageId: data.result?.message_id };
}

/**
 * Cross-posts a Short teaser + YouTube Long-Form link into a linked Telegram Channel/Community
 * so Telegram's algorithmic news feed funnels viewers directly to YouTube.
 */
export async function crossPostToTelegramChannel({
  botToken = process.env.TELEGRAM_BOT_TOKEN,
  channelChatId = process.env.TELEGRAM_COMMUNITY_CHANNEL_ID,
  teaserText,
  youtubeUrl,
  fetchImpl = fetch,
}) {
  if (!botToken || !channelChatId) return { posted: false, reason: 'TELEGRAM_CHANNEL_UNCONFIGURED' };

  const res = await fetchImpl(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: channelChatId,
      text: `${teaserText}\n\nWatch full breakdown: ${youtubeUrl}`,
      reply_markup: {
        inline_keyboard: [[{ text: 'Watch Full Video on YouTube', url: youtubeUrl }]],
      },
    }),
  });

  if (!res.ok) return { posted: false, reason: `HTTP_${res.status}` };
  const data = await res.json();
  return { posted: Boolean(data.ok), messageId: String(data.result?.message_id || '') };
}
