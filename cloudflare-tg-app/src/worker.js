/**
 * SIMPLYYTR 5.2 — Cloudflare Workers Telegram Bot + Mini App API + R2 Media Streaming + 24/7 Cron
 *
 * Zero external npm dependencies (native Web Crypto + Fetch + Cloudflare D1 + R2).
 * Handles:
 *   - Telegram Bot Webhook (/start, /status, /videos, /dispatch, /pause, /resume)
 *   - Global Platform Pause / Resume kill-switch (blocks new renders & cron ticks)
 *   - Video, Render Job & Creator Delete endpoints (deletes R2 media + D1 rows)
 *   - Telegram Mini App REST API (initData HMAC-SHA256 verified when provided)
 *   - R2 Video & Thumbnail Streaming with HTTP Range Requests (/media/*)
 *   - Copy-to-YouTube Pack Delivery & Manual Upload Tracking (READY -> UPLOADED)
 *   - Zero-YouTube-API RSS Outlier Scan (/api/outliers/scan)
 *   - Incoming GPU Render Complete Webhook (Modal L4 / Kaggle T4x2 -> Telegram Topic)
 *   - 24/7 Cron Triggers (Zero-YouTube-API RSS outlier polling + opt-in autonomous package creation)
 *   - Fail-closed autonomy mode (SUPERVISED default, AUTONOMOUS explicit opt-in) + verbatim grounding
 */

import {
  getAutonomyMode,
  setAutonomyMode,
  normalizeAutonomyMode,
  isValidChannelId,
  scanChannelOutliers,
  runAutonomyTick,
  formatTickTelegram,
} from './autonomy.js';
import { compileJobEdl } from './edlCompiler.js';
import { extractOutlierDna, evaluateSourceLicense } from './cloner.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Telegram-Init-Data, Range',
  'Access-Control-Expose-Headers': 'Content-Range, Accept-Ranges, Content-Length, Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

function safeJsonParse(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isSafeR2Key(key = '') {
  if (!key || key.startsWith('/') || key.includes('..') || key.includes('\\')) return false;
  return key.startsWith('episodes/') || key.startsWith('renders/');
}

function guessContentType(key = '') {
  const lower = key.toLowerCase();
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  return 'application/octet-stream';
}

function formatVideoRow(row, origin) {
  const base = origin || '';
  return {
    id: row.id,
    creatorId: row.creator_id,
    episodeSlug: row.episode_slug,
    clipType: row.clip_type,
    title: row.title,
    altTitles: safeJsonParse(row.alt_titles_json, []),
    description: row.description || '',
    tags: safeJsonParse(row.tags_json, []),
    hashtags: safeJsonParse(row.hashtags_json, []),
    r2VideoKey: row.r2_video_key,
    r2ThumbKey: row.r2_thumb_key || '',
    videoUrl: row.r2_video_key ? `${base}/media/${row.r2_video_key}` : '',
    downloadUrl: row.r2_video_key ? `${base}/media/${row.r2_video_key}?download=1` : '',
    thumbUrl: row.r2_thumb_key ? `${base}/media/${row.r2_thumb_key}` : '',
    sizeBytes: Number(row.size_bytes || 0),
    rightsStatus: row.rights_status || 'VERIFY_RIGHTS',
    youtubeStatus: row.youtube_status || 'READY',
    youtubeUrl: row.youtube_url || '',
    createdAt: row.created_at,
    uploadedAt: row.uploaded_at || null,
  };
}

/**
 * Native Web Crypto HMAC-SHA256 verification for Telegram Mini App initData.
 */
export async function verifyTelegramInitDataWebCrypto(initData, botToken) {
  if (!initData || !botToken) return { valid: false, reason: 'MISSING_PARAMS' };
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { valid: false, reason: 'MISSING_HASH' };

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k !== 'hash') pairs.push(`${k}=${v}`);
  }
  pairs.sort();
  const dataCheckString = pairs.join('\n');

  const enc = new TextEncoder();
  const subtle = globalThis.crypto?.subtle || (await import('node:crypto')).webcrypto.subtle;
  const webAppKey = await subtle.importKey('raw', enc.encode('WebAppData'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const secretKeyBytes = await subtle.sign('HMAC', webAppKey, enc.encode(botToken));
  const hmacKey = await subtle.importKey('raw', secretKeyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBytes = await subtle.sign('HMAC', hmacKey, enc.encode(dataCheckString));
  const computedHex = [...new Uint8Array(sigBytes)].map((b) => b.toString(16).padStart(2, '0')).join('');

  return { valid: computedHex === hash.toLowerCase(), userRaw: params.get('user') };
}

export function parseYouTubeRssXml(xml = '') {
  const entries = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const b = m[1];
    const tag = (t) => (b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`)) || [])[1]?.trim() || '';
    const views = Number((b.match(/<media:statistics[^>]*views="(\d+)"/) || [])[1] || 0);
    const videoId = tag('yt:videoId');
    if (videoId) {
      entries.push({ videoId, channelId: tag('yt:channelId'), title: tag('title'), views });
    }
  }
  return entries;
}

export function parseStudioCsvLines(csvText = '') {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const [title, viewsStr, ctrStr, apvStr] = lines[i].split(',');
    if (!title || title.toLowerCase() === 'total') continue;
    const views = Number((viewsStr || '0').replace(/[^0-9.]/g, '')) || 0;
    const ctr = Number((ctrStr || '0').replace(/[^0-9.]/g, '')) || 0;
    const apv = Number((apvStr || '0').replace(/[^0-9.]/g, '')) || 0;
    const reward = Number(((apv / 100) * 0.55 + Math.min(1, ctr / 12) * 0.35 + Math.min(1, Math.log10(Math.max(10, views)) / 6) * 0.1).toFixed(3));
    rows.push({ title: title.trim(), views, ctr, apv, reward, verdict: reward >= 0.65 ? 'SCALE_WINNER' : 'ITERATE_HOOK' });
  }
  return rows;
}

function escapeHtml(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function isPlatformPaused(env) {
  if (!env.DB) return false;
  try {
    const row = await env.DB.prepare("SELECT value FROM system_state WHERE key = 'platform_paused'").first();
    return row?.value === '1';
  } catch {
    return false;
  }
}

async function setPlatformPaused(env, paused) {
  if (!env.DB) return;
  const val = paused ? '1' : '0';
  await env.DB.prepare(
    "INSERT INTO system_state (key, value, updated_at) VALUES ('platform_paused', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')"
  )
    .bind(val)
    .run();
}

async function deleteR2KeysForVideo(env, row) {
  const deletedKeys = [];
  if (!env.MEDIA_BUCKET || !row) return deletedKeys;
  for (const key of [row.r2_video_key, row.r2_thumb_key]) {
    if (key && isSafeR2Key(key)) {
      await env.MEDIA_BUCKET.delete(key);
      deletedKeys.push(key);
    }
  }
  return deletedKeys;
}

function isOperatorAuthorized(request, env, verifiedUserId) {
  const auth = request.headers.get('Authorization') || '';
  if (env.PIPELINE_SECRET && auth === `Bearer ${env.PIPELINE_SECRET}`) {
    return true;
  }
  if (verifiedUserId && env.TELEGRAM_OPERATOR_CHAT_ID) {
    if (String(verifiedUserId) === String(env.TELEGRAM_OPERATOR_CHAT_ID)) {
      return true;
    }
  }
  return false;
}

async function pruneUploadedVideos(env, olderThanDays = 7) {
  if (!env.DB) return { deletedCount: 0, deletedIds: [], freedBytes: 0 };
  const days = Math.max(1, Math.min(365, Math.floor(Number(olderThanDays) || 7)));
  const rows = (
    await env.DB.prepare(
      `SELECT id, r2_video_key, r2_thumb_key, size_bytes FROM videos WHERE youtube_status = 'UPLOADED' AND uploaded_at IS NOT NULL AND uploaded_at < datetime('now', '-${days} days')`
    ).all()
  ).results || [];
  let freedBytes = 0;
  const deletedIds = [];
  for (const row of rows) {
    await deleteR2KeysForVideo(env, row);
    await env.DB.prepare('DELETE FROM videos WHERE id = ?').bind(row.id).run();
    freedBytes += Number(row.size_bytes || 0);
    deletedIds.push(row.id);
  }
  return { deletedCount: deletedIds.length, deletedIds, freedBytes, olderThanDays: days };
}

async function callTelegram(env, method, payload) {
  if (!env.TELEGRAM_BOT_TOKEN) return { ok: false, skipped: true };
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json();
}

async function sendTelegramMessage(env, { chatId, threadId, text, replyMarkup }) {
  if (!env.TELEGRAM_BOT_TOKEN || !chatId) return { ok: false, skipped: true };
  // Telegram only allows message_thread_id in forum supergroups (-100...), never personal DMs.
  const includeThread = String(chatId).startsWith('-100') && Number(threadId) > 0;
  return callTelegram(env, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
    ...(includeThread ? { message_thread_id: Number(threadId) } : {}),
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

async function handleMediaRequest(request, env, url) {
  const rawKey = decodeURIComponent(url.pathname.slice('/media/'.length));
  if (!isSafeR2Key(rawKey)) {
    return json({ error: 'INVALID_MEDIA_KEY' }, 400);
  }
  if (!env.MEDIA_BUCKET) {
    return json({ error: 'R2_NOT_BOUND' }, 503);
  }

  const download = url.searchParams.get('download') === '1';
  const fileName = rawKey.split('/').pop() || 'media';
  const contentType = guessContentType(rawKey);

  if (request.method === 'HEAD') {
    const head = await env.MEDIA_BUCKET.head(rawKey);
    if (!head) return json({ error: 'NOT_FOUND' }, 404);
    const headers = new Headers(CORS_HEADERS);
    headers.set('Content-Type', head.httpMetadata?.contentType || contentType);
    headers.set('Content-Length', String(head.size));
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', 'public, max-age=3600');
    if (download) headers.set('Content-Disposition', `attachment; filename="${fileName}"`);
    return new Response(null, { status: 200, headers });
  }

  const rangeHeader = request.headers.get('Range');
  const obj = rangeHeader
    ? await env.MEDIA_BUCKET.get(rawKey, { range: request.headers })
    : await env.MEDIA_BUCKET.get(rawKey);

  if (!obj) {
    return json({ error: 'NOT_FOUND' }, 404);
  }

  const headers = new Headers(CORS_HEADERS);
  headers.set('Content-Type', obj.httpMetadata?.contentType || contentType);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'public, max-age=3600');
  if (obj.httpEtag) headers.set('ETag', obj.httpEtag);
  if (download) headers.set('Content-Disposition', `attachment; filename="${fileName}"`);

  if (rangeHeader && obj.range) {
    const start = Number(obj.range.offset || 0);
    const length = Number(obj.range.length ?? obj.size - start);
    const end = Math.max(start, start + length - 1);
    headers.set('Content-Range', `bytes ${start}-${end}/${obj.size}`);
    headers.set('Content-Length', String(length));
    return new Response(obj.body, { status: 206, headers });
  }

  headers.set('Content-Length', String(obj.size));
  return new Response(obj.body, { status: 200, headers });
}

async function handleTelegramWebhook(request, env) {
  const expectedSecret = (env.TELEGRAM_WEBHOOK_SECRET || '').trim();
  const gotSecret = request.headers.get('X-Telegram-Bot-Api-Secret-Token') || '';
  if (expectedSecret && gotSecret !== expectedSecret) {
    return json({ error: 'UNAUTHORIZED_WEBHOOK' }, 401);
  }

  const update = await request.json();
  const msg = update.message;
  if (!msg) return json({ ok: true });

  const chatId = msg.chat?.id;
  const threadId = msg.message_thread_id || 0;
  const text = (msg.text || '').trim();
  const miniAppUrl = env.MINI_APP_URL || 'https://simplyytr-tma.etlabcode.workers.dev';

  if (text.startsWith('/start')) {
    const vidCount = env.DB
      ? Number((await env.DB.prepare('SELECT COUNT(*) AS c FROM videos').first())?.c || 0)
      : 0;
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: `<b>SIMPLYYTR 5.2 — Multi-Creator Broadcast OS</b>\n\n<b>${vidCount}</b> rendered videos ready in Cloudflare R2 for review &amp; Copy-to-YouTube upload.\n\nTap below to open the Studio Mini App.`,
      replyMarkup: {
        inline_keyboard: [[{ text: 'Open Creator Studio', web_app: { url: miniAppUrl } }]],
      },
    });
  } else if (text.startsWith('/videos')) {
    const rows = env.DB
      ? (await env.DB.prepare("SELECT clip_type, title, youtube_status FROM videos ORDER BY created_at DESC LIMIT 8").all()).results || []
      : [];
    const lines = rows.map((v) => `• [${v.clip_type}] <b>${escapeHtml(v.title.slice(0, 48))}</b> — ${v.youtube_status}`);
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: `<b>Latest Ready Videos</b>\n${lines.join('\n') || 'No videos uploaded yet.'}`,
      replyMarkup: {
        inline_keyboard: [[{ text: 'Watch & Upload in Studio', web_app: { url: miniAppUrl } }]],
      },
    });
  } else if (text.startsWith('/status')) {
    const res = env.DB ? await env.DB.prepare('SELECT name, mode, stage, views_30d FROM creators ORDER BY views_30d DESC').all() : { results: [] };
    const vidStat = env.DB
      ? await env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN youtube_status='UPLOADED' THEN 1 ELSE 0 END) AS uploaded FROM videos").first()
      : { total: 0, uploaded: 0 };
    const lines = (res.results || []).map((c) => `• <b>${escapeHtml(c.name)}</b> (${escapeHtml(c.mode)}) — ${escapeHtml(c.stage)}`);
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: `<b>Creator Fleet Status</b>\n${lines.join('\n') || 'No creators yet.'}\n\nVideos in R2: <b>${vidStat?.total || 0}</b> (Uploaded: <b>${vidStat?.uploaded || 0}</b>)\nGPU Backend: <code>${env.MODAL_WEBHOOK_URL ? escapeHtml(env.COMPUTE_BACKEND || 'MODAL_L4') : 'QUEUE_ONLY (Modal unset)'}</code>`,
    });
  } else if (text.startsWith('/pause')) {
    await setPlatformPaused(env, true);
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: '<b>Platform PAUSED</b> — New render dispatches and scheduled cron ticks are stopped until you send <code>/resume</code> or tap Resume in the Studio.',
    });
  } else if (text.startsWith('/resume')) {
    await setPlatformPaused(env, false);
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: '<b>Platform RESUMED</b> — New render dispatches and scheduled cron ticks are active again.',
    });
  } else if (text.startsWith('/autonomy')) {
    const arg = text.split(/\s+/)[1] || '';
    try {
      if (arg) {
        const requested = normalizeAutonomyMode(arg);
        if (!requested) {
          await sendTelegramMessage(env, {
            chatId,
            threadId,
            text: 'Usage: <code>/autonomy supervised</code> or <code>/autonomy autonomous</code>',
          });
        } else {
          const mode = await setAutonomyMode(env, requested);
          await sendTelegramMessage(env, {
            chatId,
            threadId,
            text:
              mode === 'AUTONOMOUS'
                ? '<b>Autonomy mode: AUTONOMOUS</b> — scheduled ticks will build grounded packages and queue renders only when every claim is verbatim-verified against retrieved sources and all compliance gates pass. Unverifiable items stay NEEDS_REVIEW.'
                : '<b>Autonomy mode: SUPERVISED</b> — scheduled ticks scan RSS only; all packages stay operator-reviewed.',
          });
        }
      } else {
        const mode = await getAutonomyMode(env);
        await sendTelegramMessage(env, {
          chatId,
          threadId,
          text: `<b>Autonomy mode: ${escapeHtml(mode)}</b>\nUsage: <code>/autonomy supervised</code> or <code>/autonomy autonomous</code>`,
        });
      }
    } catch (err) {
      await sendTelegramMessage(env, { chatId, threadId, text: `Autonomy update failed: ${escapeHtml(String(err.message || err))}` });
    }
  } else if (text.startsWith('/maintain')) {
    const paused = await isPlatformPaused(env);
    if (paused) {
      await sendTelegramMessage(env, {
        chatId,
        threadId,
        text: 'Platform is currently <b>PAUSED</b> — send <code>/resume</code> before running a maintenance pass.',
      });
    } else {
      try {
        const summary = await runAutonomyTick({ env, event: { cron: 'manual' } });
        await sendTelegramMessage(env, { chatId, threadId, text: formatTickTelegram(summary, 'SIMPLYYTR Manual Pass') });
      } catch (err) {
        await sendTelegramMessage(env, { chatId, threadId, text: `Maintenance pass failed: ${escapeHtml(String(err.message || err))}` });
      }
    }
  } else if (text.startsWith('/dispatch')) {
    const paused = await isPlatformPaused(env);
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: paused
        ? 'Platform is currently <b>PAUSED</b> — send <code>/resume</code> before dispatching new content.'
        : env.MODAL_WEBHOOK_URL
          ? `Queued batch render dispatched to <code>${escapeHtml(env.COMPUTE_BACKEND || 'MODAL_L4')}</code>.`
          : 'MODAL_WEBHOOK_URL is not configured yet — open the Mini App to manage ready videos or add jobs to the D1 queue.',
    });
  } else {
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: 'Commands: <code>/start</code> • <code>/videos</code> • <code>/status</code> • <code>/pause</code> • <code>/resume</code> • <code>/autonomy</code> • <code>/maintain</code>',
    });
  }
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      const [paused, autonomyMode] = await Promise.all([isPlatformPaused(env), getAutonomyMode(env)]);
      return json({
        status: 'ok',
        service: 'simplyytr-tg-studio',
        compute: env.COMPUTE_BACKEND || 'MODAL_L4',
        paused,
        autonomyMode,
        modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
        workerPullEnabled: Boolean(env.PIPELINE_SECRET),
        openrouterConfigured: Boolean(env.OPENROUTER_API_KEY),
        geminiConfigured: Boolean(env.GEMINI_API_KEY),
        r2Bound: Boolean(env.MEDIA_BUCKET),
        d1Bound: Boolean(env.DB),
      });
    }

    if (url.pathname.startsWith('/media/') && (request.method === 'GET' || request.method === 'HEAD')) {
      return handleMediaRequest(request, env, url);
    }

    if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
      return handleTelegramWebhook(request, env);
    }

    // Incoming webhook from Modal L4 or Kaggle T4x2 when a render finishes
    if (url.pathname === '/api/webhook/render-complete' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.PIPELINE_SECRET || auth !== `Bearer ${env.PIPELINE_SECRET}`) {
        return json({ error: 'UNAUTHORIZED_WORKER' }, 401);
      }
      const body = await request.json().catch(() => ({}));
      let job = null;
      if (env.DB && body.jobId) {
        try {
          job = await env.DB.prepare('SELECT id, creator_id, title FROM render_jobs WHERE id = ?').bind(body.jobId).first();
        } catch {
          job = null;
        }
        await env.DB.prepare("UPDATE render_jobs SET status = 'DONE', media_url = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(body.mediaUrl || body.r2VideoKey || '', body.jobId)
          .run();
      }

      // Register a ready-to-publish video row when the worker uploaded media to R2.
      let videoRow = null;
      if (env.DB && body.r2VideoKey && isSafeR2Key(body.r2VideoKey)) {
        const videoId = String(body.videoId || `vid_${String(body.jobId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '_')}`).slice(0, 120);
        const creatorId = String(body.creatorId || job?.creator_id || 'cr_2').slice(0, 80);
        const title = String(body.title || job?.title || 'Untitled').slice(0, 120);
        const episodeSlug = String(body.episodeSlug || body.jobId || videoId).slice(0, 120);
        const clipType = body.clipType || 'SHORT';
        try {
          await env.DB.prepare(
            'INSERT OR REPLACE INTO videos (id, creator_id, episode_slug, clip_type, title, alt_titles_json, description, tags_json, hashtags_json, r2_video_key, r2_thumb_key, size_bytes, rights_status, youtube_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              videoId,
              creatorId,
              episodeSlug,
              clipType,
              title,
              JSON.stringify(Array.isArray(body.altTitles) ? body.altTitles : []),
              String(body.description || ''),
              JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
              JSON.stringify(Array.isArray(body.hashtags) ? body.hashtags : []),
              body.r2VideoKey,
              typeof body.r2ThumbKey === 'string' ? body.r2ThumbKey : '',
              Number(body.sizeBytes || 0),
              body.rightsStatus || 'VERIFY_RIGHTS',
              'READY'
            )
            .run();
          videoRow = { id: videoId };
        } catch {
          videoRow = null;
        }
      }

      const mediaBase = String(env.WORKER_URL || '').replace(/\/+$/, '');
      const downloadUrl =
        body.mediaUrl || (body.r2VideoKey && mediaBase ? `${mediaBase}/media/${body.r2VideoKey}?download=1` : '');
      const lines = [
        `<b>Export Pack Ready</b> — ${escapeHtml(body.title || job?.title || body.jobId || '')}`,
        `Channel: ${escapeHtml(body.channelName || body.channelId || body.creatorId || job?.creator_id || '')}`,
        downloadUrl ? `Video: ${escapeHtml(downloadUrl)}` : `Video: ${escapeHtml(body.mediaUrl || 'Uploaded to R2')}`,
      ];
      if (videoRow) lines.push('Status: READY — open Studio to review &amp; Copy-to-YouTube pack.');
      const replyMarkup = downloadUrl
        ? {
            inline_keyboard: [
              [{ text: 'Download MP4', url: downloadUrl }],
              ...(env.MINI_APP_URL ? [[{ text: 'Open Studio', web_app: { url: env.MINI_APP_URL } }]] : []),
            ],
          }
        : undefined;
      const sent = await sendTelegramMessage(env, {
        chatId: env.TELEGRAM_OPERATOR_CHAT_ID,
        threadId: body.topicThreadId || 0,
        text: lines.join('\n'),
        replyMarkup,
      });
      return json({ ok: true, notified: Boolean(sent && sent.ok), videoId: videoRow ? videoRow.id : null });
    }

    // Fail-closed pull-queue endpoint for Kaggle T4x2 / Modal / external GPU workers.
    if (url.pathname === '/api/worker/claim-job' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.PIPELINE_SECRET || auth !== `Bearer ${env.PIPELINE_SECRET}`) {
        return json({ error: 'UNAUTHORIZED_WORKER' }, 401);
      }
      if (await isPlatformPaused(env)) {
        return json({ ok: true, paused: true, job: null });
      }
      if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
      const job = await env.DB.prepare(
        "SELECT * FROM render_jobs WHERE status IN ('QUEUED', 'QUEUED_NO_GPU') ORDER BY created_at ASC LIMIT 1"
      ).first();
      if (!job) {
        return json({ ok: true, paused: false, job: null });
      }
      const leased = await env.DB.prepare(
        "UPDATE render_jobs SET status = 'RENDERING', updated_at = datetime('now') WHERE id = ? AND status IN ('QUEUED', 'QUEUED_NO_GPU')"
      )
        .bind(job.id)
        .run();
      if (leased?.meta?.changes === 0) {
        return json({ ok: true, paused: false, job: null });
      }
      let creator = null;
      try {
        creator = await env.DB.prepare('SELECT id, name, persona, niche, voice_engine, telegram_topic_id FROM creators WHERE id = ?')
          .bind(job.creator_id)
          .first();
      } catch {
        creator = null;
      }
      let edl = safeJsonParse(job.edl_json, null);
      if (!edl || !Array.isArray(edl.shots) || edl.shots.length < 6) {
        edl = await compileJobEdl({
          title: job.title,
          hook: job.hook_line || '',
          body: job.script_body || '',
          loopBridge: job.loop_bridge || '',
          format: job.format || '9:16',
          openrouterApiKey: env.OPENROUTER_API_KEY || '',
          openrouterModel: env.OPENROUTER_MODEL || 'openrouter/free',
          apiKey: env.GEMINI_API_KEY || '',
          model: env.GEMINI_MODEL || 'gemini-2.5-flash',
        });
      }
      return json({ ok: true, paused: false, job: { ...job, status: 'RENDERING' }, creator, edl });
    }

    // Fail-closed R2 binary upload proxy so Kaggle workers only need PIPELINE_SECRET (no R2 S3 keys).
    if (url.pathname === '/api/worker/upload-media' && request.method === 'PUT') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.PIPELINE_SECRET || auth !== `Bearer ${env.PIPELINE_SECRET}`) {
        return json({ error: 'UNAUTHORIZED_WORKER' }, 401);
      }
      const key = String(url.searchParams.get('key') || '').trim();
      if (!key.startsWith('renders/') || !isSafeR2Key(key)) {
        return json({ error: 'INVALID_MEDIA_KEY', message: 'Key must start with renders/ with no path traversal.' }, 400);
      }
      if (!env.MEDIA_BUCKET) return json({ error: 'R2_NOT_BOUND' }, 503);
      const contentType = request.headers.get('Content-Type') || guessContentType(key);
      const bytes = await request.arrayBuffer();
      if (!bytes || bytes.byteLength === 0) {
        return json({ error: 'EMPTY_BODY' }, 400);
      }
      await env.MEDIA_BUCKET.put(key, bytes, { httpMetadata: { contentType } });
      return json({ ok: true, key, sizeBytes: bytes.byteLength, contentType });
    }

    // Fail-closed job failure hook so failed Kaggle jobs don't stay stuck in RENDERING.
    if (url.pathname === '/api/worker/fail-job' && request.method === 'POST') {
      const auth = request.headers.get('Authorization') || '';
      if (!env.PIPELINE_SECRET || auth !== `Bearer ${env.PIPELINE_SECRET}`) {
        return json({ error: 'UNAUTHORIZED_WORKER' }, 401);
      }
      const body = await request.json().catch(() => ({}));
      if (!body.jobId) return json({ error: 'MISSING_JOB_ID' }, 400);
      if (env.DB) {
        await env.DB.prepare("UPDATE render_jobs SET status = 'FAILED', updated_at = datetime('now') WHERE id = ?")
          .bind(body.jobId)
          .run();
      }
      return json({ ok: true, jobId: body.jobId, status: 'FAILED' });
    }

    // Mini App API routes (verify Telegram initData when provided)
    if (url.pathname.startsWith('/api/')) {
      const initData = request.headers.get('X-Telegram-Init-Data') || '';
      let verifiedUserId = null;
      if (env.TELEGRAM_BOT_TOKEN && initData) {
        const check = await verifyTelegramInitDataWebCrypto(initData, env.TELEGRAM_BOT_TOKEN);
        if (!check.valid) return json({ error: 'INVALID_TELEGRAM_INIT_DATA' }, 401);
        const u = safeJsonParse(check.userRaw, null);
        if (u?.id) verifiedUserId = String(u.id);
      }

      if (env.REQUIRE_OPERATOR_AUTH === '1' && request.method === 'POST') {
        if (!isOperatorAuthorized(request, env, verifiedUserId)) {
          return json({ error: 'UNAUTHORIZED_OPERATOR', message: 'Provide valid X-Telegram-Init-Data or Bearer PIPELINE_SECRET.' }, 401);
        }
      }

      if (url.pathname === '/api/system/state' && request.method === 'GET') {
        const [paused, autonomyMode] = await Promise.all([isPlatformPaused(env), getAutonomyMode(env)]);
        return json({
          ok: true,
          paused,
          autonomyMode,
          modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
        });
      }

      if (url.pathname === '/api/system/toggle' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const paused = Boolean(b.paused);
        await setPlatformPaused(env, paused);
        return json({ ok: true, paused });
      }

      if (url.pathname === '/api/system/autonomy' && request.method === 'POST') {
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        const b = await request.json().catch(() => ({}));
        try {
          const autonomyMode = await setAutonomyMode(env, b.autonomyMode);
          return json({ ok: true, autonomyMode });
        } catch (err) {
          if (err && err.code === 'INVALID_AUTONOMY_MODE') {
            return json({ error: 'INVALID_AUTONOMY_MODE', message: 'autonomyMode must be SUPERVISED or AUTONOMOUS' }, 400);
          }
          return json({ error: 'AUTONOMY_UPDATE_FAILED', message: String(err.message || err) }, 500);
        }
      }

      if (url.pathname === '/api/overview' && request.method === 'GET') {
        const [videosRes, jobsRes, creatorsRes, outliersRes, bountiesRes, paused, autonomyMode] = env.DB
          ? await Promise.all([
              env.DB.prepare('SELECT * FROM videos ORDER BY episode_slug ASC, clip_type DESC, id ASC').all(),
              env.DB.prepare('SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 30').all(),
              env.DB.prepare('SELECT * FROM creators ORDER BY created_at DESC').all(),
              env.DB.prepare('SELECT * FROM outliers ORDER BY multiplier DESC, views DESC LIMIT 40').all(),
              env.DB.prepare('SELECT * FROM bounties ORDER BY gross_cpm DESC').all(),
              isPlatformPaused(env),
              getAutonomyMode(env),
            ])
          : [{ results: [] }, { results: [] }, { results: [] }, { results: [] }, { results: [] }, false, 'SUPERVISED'];
        let packages = [];
        if (env.DB) {
          try {
            packages =
              (
                await env.DB.prepare(
                  'SELECT id, creator_id, job_id, source_video_id, topic, title, status, total_claims, verified_claims, decision_reason, created_at FROM content_packages ORDER BY created_at DESC LIMIT 20'
                ).all()
              ).results || [];
          } catch {
            packages = [];
          }
        }
        const videos = (videosRes.results || []).map((r) => formatVideoRow(r, url.origin));
        return json({
          videos,
          jobs: jobsRes.results || [],
          creators: creatorsRes.results || [],
          outliers: outliersRes.results || [],
          bounties: bountiesRes.results || [],
          packages,
          paused: Boolean(paused),
          autonomyMode,
          compute: env.COMPUTE_BACKEND || 'MODAL_L4',
          modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
          geminiConfigured: Boolean(env.GEMINI_API_KEY),
        });
      }

      if (url.pathname === '/api/packages' && request.method === 'GET') {
        let packages = [];
        if (env.DB) {
          try {
            packages =
              (await env.DB.prepare('SELECT * FROM content_packages ORDER BY created_at DESC LIMIT 50').all()).results || [];
          } catch {
            packages = [];
          }
        }
        return json({ packages, autonomyMode: await getAutonomyMode(env) });
      }

      if (url.pathname === '/api/autonomy/run' && request.method === 'POST') {
        if (await isPlatformPaused(env)) {
          return json({ error: 'PLATFORM_PAUSED', message: 'Platform is paused. Tap Resume before running a maintenance pass.' }, 409);
        }
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        try {
          const summary = await runAutonomyTick({ env, event: { cron: 'manual' } });
          return json({ ok: true, ...summary });
        } catch (err) {
          return json({ error: 'AUTONOMY_RUN_FAILED', message: String(err.message || err) }, 500);
        }
      }

      if (url.pathname === '/api/videos' && request.method === 'GET') {
        const rows = env.DB
          ? (await env.DB.prepare('SELECT * FROM videos ORDER BY episode_slug ASC, clip_type DESC, id ASC').all()).results || []
          : [];
        return json({ videos: rows.map((r) => formatVideoRow(r, url.origin)) });
      }

      if (url.pathname === '/api/videos/status' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_VIDEO_ID' }, 400);
        const status = b.youtubeStatus === 'UPLOADED' ? 'UPLOADED' : 'READY';
        const ytUrl = typeof b.youtubeUrl === 'string' ? b.youtubeUrl.trim().slice(0, 300) : '';
        if (env.DB) {
          await env.DB.prepare(
            "UPDATE videos SET youtube_status = ?, youtube_url = ?, uploaded_at = CASE WHEN ? = 'UPLOADED' THEN datetime('now') ELSE NULL END WHERE id = ?"
          )
            .bind(status, ytUrl, status, b.id)
            .run();
        }
        return json({ ok: true, id: b.id, youtubeStatus: status, youtubeUrl: ytUrl });
      }

      if (url.pathname === '/api/videos/delete' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_VIDEO_ID' }, 400);
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        const row = await env.DB.prepare('SELECT id, r2_video_key, r2_thumb_key, size_bytes FROM videos WHERE id = ?').bind(b.id).first();
        if (!row) return json({ error: 'VIDEO_NOT_FOUND' }, 404);
        const deletedR2Keys = await deleteR2KeysForVideo(env, row);
        await env.DB.prepare('DELETE FROM videos WHERE id = ?').bind(b.id).run();
        return json({ ok: true, id: b.id, freedBytes: Number(row.size_bytes || 0), deletedR2Keys });
      }

      if (url.pathname === '/api/videos/delete-uploaded' && request.method === 'POST') {
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        const rows = (await env.DB.prepare("SELECT id, r2_video_key, r2_thumb_key, size_bytes FROM videos WHERE youtube_status = 'UPLOADED'").all()).results || [];
        let freedBytes = 0;
        const deletedIds = [];
        for (const row of rows) {
          await deleteR2KeysForVideo(env, row);
          await env.DB.prepare('DELETE FROM videos WHERE id = ?').bind(row.id).run();
          freedBytes += Number(row.size_bytes || 0);
          deletedIds.push(row.id);
        }
        return json({ ok: true, deletedCount: deletedIds.length, deletedIds, freedBytes });
      }

      if (url.pathname === '/api/videos/prune-uploaded' && request.method === 'POST') {
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        const b = await request.json().catch(() => ({}));
        const res = await pruneUploadedVideos(env, b.olderThanDays ?? 7);
        return json({ ok: true, ...res });
      }

      if (url.pathname === '/api/videos/send-to-telegram' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id || !env.DB) return json({ error: 'MISSING_VIDEO_ID' }, 400);
        const row = await env.DB.prepare('SELECT * FROM videos WHERE id = ?').bind(b.id).first();
        if (!row) return json({ error: 'VIDEO_NOT_FOUND' }, 404);
        const video = formatVideoRow(row, url.origin);
        const targetChatId = verifiedUserId || env.TELEGRAM_OPERATOR_CHAT_ID;
        if (!targetChatId || !env.TELEGRAM_BOT_TOKEN) {
          return json({ error: 'TELEGRAM_NOT_CONFIGURED' }, 503);
        }

        const captionText =
          `<b>${escapeHtml(video.title)}</b>\n` +
          `[${escapeHtml(video.clipType)}] ${(video.sizeBytes / 1048576).toFixed(1)} MB • <i>${escapeHtml(video.rightsStatus)}</i>\n\n` +
          `${escapeHtml(video.description.slice(0, 650))}\n\n` +
          `<b>Download MP4:</b> ${escapeHtml(video.downloadUrl)}`;

        // Telegram Bot API limits URL video fetch to ~20-50MB; send photo+link cleanly for larger MP4s
        if (video.sizeBytes > 0 && video.sizeBytes <= 19 * 1024 * 1024) {
          const sent = await callTelegram(env, 'sendVideo', {
            chat_id: targetChatId,
            video: video.videoUrl,
            caption: captionText.slice(0, 1020),
            parse_mode: 'HTML',
            supports_streaming: true,
          });
          if (sent?.ok) return json({ ok: true, mode: 'VIDEO_FILE' });
        }

        const msgSent = await sendTelegramMessage(env, {
          chatId: targetChatId,
          text: captionText,
          replyMarkup: {
            inline_keyboard: [[{ text: 'Download MP4', url: video.downloadUrl }]],
          },
        });
        return json({ ok: Boolean(msgSent?.ok), mode: 'DOWNLOAD_LINK', detail: msgSent?.description || null });
      }

      if (url.pathname === '/api/jobs' && request.method === 'GET') {
        const jobs = env.DB ? (await env.DB.prepare('SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 30').all()).results : [];
        return json({ jobs, modalConfigured: Boolean(env.MODAL_WEBHOOK_URL) });
      }

      if (url.pathname === '/api/creators' && request.method === 'GET') {
        const creators = env.DB ? (await env.DB.prepare('SELECT * FROM creators ORDER BY created_at DESC').all()).results : [];
        const bounties = env.DB ? (await env.DB.prepare('SELECT * FROM bounties ORDER BY gross_cpm DESC').all()).results : [];
        return json({ creators, bounties, compute: env.COMPUTE_BACKEND || 'MODAL_L4', modalConfigured: Boolean(env.MODAL_WEBHOOK_URL) });
      }

      if (url.pathname === '/api/creators/create' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const id = `cr_${Date.now()}`;
        let rssIds = [];
        if (b.rssFeedIds !== undefined) {
          const rawList = Array.isArray(b.rssFeedIds)
            ? b.rssFeedIds
            : String(b.rssFeedIds || '').split(/[\s,]+/).filter(Boolean);
          for (const rawId of rawList) {
            const channelId = String(rawId || '').trim();
            if (!isValidChannelId(channelId)) {
              return json({ error: 'INVALID_CHANNEL_ID', message: 'RSS channel IDs must start with UC...' }, 400);
            }
            if (!rssIds.includes(channelId)) rssIds.push(channelId);
          }
        }
        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO creators (id, name, persona, niche, mode, voice_engine, cadence, telegram_topic_id, rss_feed_ids) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              id,
              b.name || 'New Creator',
              b.persona || 'Autonomous Creator',
              b.niche || 'High-RPM Niche',
              b.mode || 'OUTLIER_DNA_CLONE',
              b.voiceEngine || 'KOKORO_82M',
              b.cadence || '2 Long + 7 Shorts/wk',
              Number(b.topicId || 0),
              JSON.stringify(rssIds)
            )
            .run();
        }
        return json({ ok: true, id, rssFeedIds: rssIds }, 201);
      }

      if (url.pathname === '/api/creators/rss' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        if (!b.id) return json({ error: 'MISSING_CREATOR_ID' }, 400);
        if (!env.DB) return json({ error: 'D1_NOT_BOUND' }, 503);
        let rssIds = [];
        if (b.rssFeedIds !== undefined) {
          const rawList = Array.isArray(b.rssFeedIds)
            ? b.rssFeedIds
            : String(b.rssFeedIds || '').split(/[\s,]+/).filter(Boolean);
          for (const rawId of rawList) {
            const channelId = String(rawId || '').trim();
            if (!isValidChannelId(channelId)) {
              return json({ error: 'INVALID_CHANNEL_ID', message: 'RSS channel IDs must start with UC...' }, 400);
            }
            if (!rssIds.includes(channelId)) rssIds.push(channelId);
          }
        }
        const existing = await env.DB.prepare('SELECT id FROM creators WHERE id = ?').bind(b.id).first();
        if (!existing) return json({ error: 'CREATOR_NOT_FOUND' }, 404);
        await env.DB.prepare('UPDATE creators SET rss_feed_ids = ? WHERE id = ?')
          .bind(JSON.stringify(rssIds), b.id)
          .run();
        return json({ ok: true, id: b.id, rssFeedIds: rssIds });
      }

      if (url.pathname === '/api/creators/toggle' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_CREATOR_ID' }, 400);
        const running = b.running ? 1 : 0;
        const stage = running ? 'READY' : 'PAUSED';
        if (env.DB) {
          await env.DB.prepare('UPDATE creators SET running = ?, stage = ? WHERE id = ?').bind(running, stage, b.id).run();
        }
        return json({ ok: true, id: b.id, running: Boolean(running), stage });
      }

      if (url.pathname === '/api/creators/delete' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_CREATOR_ID' }, 400);
        if (env.DB) {
          await env.DB.prepare('DELETE FROM creators WHERE id = ?').bind(b.id).run();
        }
        return json({ ok: true, id: b.id });
      }

      if (url.pathname === '/api/outliers' && request.method === 'GET') {
        const outliers = env.DB ? (await env.DB.prepare('SELECT * FROM outliers ORDER BY multiplier DESC, views DESC LIMIT 40').all()).results : [];
        return json({ outliers });
      }

      if (url.pathname === '/api/outliers/scan' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const channelId = String(b.channelId || '').trim();
        if (!isValidChannelId(channelId)) {
          return json({ error: 'INVALID_CHANNEL_ID', message: 'Provide a YouTube Channel ID starting with UC...' }, 400);
        }
        const scan = await scanChannelOutliers({ env, channelId, fetchImpl: fetch });
        if (!scan.ok) {
          return json({ error: scan.error || 'RSS_FETCH_FAILED', status: scan.status || 502 }, 502);
        }
        return json({ ok: true, count: scan.count, medianViews: scan.medianViews, outliers: scan.outliers });
      }

      if (url.pathname === '/api/jobs/dispatch' && request.method === 'POST') {
        if (await isPlatformPaused(env)) {
          return json({
            error: 'PLATFORM_PAUSED',
            message: 'Platform is paused. Tap Resume before creating new content.',
          }, 409);
        }
        const b = await request.json().catch(() => ({}));
        const title = String(b.title || '').trim();
        if (title.length < 3) {
          return json({ error: 'INVALID_TITLE', message: 'Provide a descriptive video title (at least 3 characters).' }, 400);
        }
        const format = b.format === '16:9' ? '16:9' : '9:16';
        const edl = await compileJobEdl({
          title,
          hook: b.hook || '',
          body: b.body || '',
          loopBridge: b.loopBridge || '',
          format,
          openrouterApiKey: env.OPENROUTER_API_KEY || '',
          openrouterModel: env.OPENROUTER_MODEL || 'openrouter/free',
          apiKey: env.GEMINI_API_KEY || '',
          model: env.GEMINI_MODEL || 'gemini-2.5-flash',
        });
        const jobId = `job_${Date.now()}`;
        const status = env.MODAL_WEBHOOK_URL ? 'DISPATCHED' : 'QUEUED_NO_GPU';
        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO render_jobs (id, creator_id, title, format, hook_line, script_body, loop_bridge, edl_json, max_cut_sec, compute_backend, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              jobId,
              b.creatorId || 'cr_1',
              edl.title || title,
              format,
              edl.hookLine || b.hook || '',
              edl.fullNarration || b.body || '',
              edl.loopBridge || b.loopBridge || '',
              JSON.stringify(edl),
              Number(b.maxCutSec || 3.2),
              env.COMPUTE_BACKEND || 'MODAL_L4',
              status
            )
            .run();
        }
        if (env.MODAL_WEBHOOK_URL) {
          await fetch(env.MODAL_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.PIPELINE_SECRET || ''}` },
            body: JSON.stringify({ jobId, ...b, edl }),
          });
        }
        return json({
          ok: true,
          jobId,
          status,
          compiler: edl.compiler,
          ...(edl.compilerError ? { compilerError: edl.compilerError } : {}),
          shotCount: edl.shots.length,
          targetDurationSec: edl.targetDurationSec,
          modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
          dispatchedTo: env.MODAL_WEBHOOK_URL ? (env.COMPUTE_BACKEND || 'MODAL_L4') : 'D1_QUEUE_ONLY',
        }, 201);
      }

      if (url.pathname === '/api/jobs/toggle' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_JOB_ID' }, 400);
        const isPause = String(b.action || '').toUpperCase() === 'PAUSE';
        const nextStatus = isPause ? 'PAUSED' : (env.MODAL_WEBHOOK_URL ? 'QUEUED' : 'QUEUED_NO_GPU');
        if (env.DB) {
          await env.DB.prepare("UPDATE render_jobs SET status = ?, updated_at = datetime('now') WHERE id = ?")
            .bind(nextStatus, b.id)
            .run();
        }
        return json({ ok: true, id: b.id, status: nextStatus });
      }

      if (url.pathname === '/api/jobs/delete' && request.method === 'POST') {
        const b = await request.json();
        if (!b.id) return json({ error: 'MISSING_JOB_ID' }, 400);
        if (env.DB) {
          await env.DB.prepare('DELETE FROM render_jobs WHERE id = ?').bind(b.id).run();
        }
        return json({ ok: true, id: b.id });
      }

      if (url.pathname === '/api/cloner/dna' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        try {
          const dna = extractOutlierDna(b);
          return json({ ok: true, dna });
        } catch (err) {
          return json({ error: err.code || 'INVALID_INPUT', message: String(err.message || err) }, 400);
        }
      }

      if (url.pathname === '/api/cloner/license-check' && request.method === 'POST') {
        const b = await request.json().catch(() => ({}));
        const result = evaluateSourceLicense(b);
        return json({ ok: true, ...result }, result.allowed ? 200 : 403);
      }

      if (url.pathname === '/api/bandit' && request.method === 'GET') {
        const weights = env.DB
          ? (await env.DB.prepare('SELECT creator_id, arm, alpha, beta, updated_at FROM bandit_weights ORDER BY updated_at DESC LIMIT 50').all()).results || []
          : [];
        return json({ ok: true, weights });
      }

      if (url.pathname === '/api/analytics/csv' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const rows = parseStudioCsvLines(body.csvText || '');
        const creatorId = String(body.creatorId || 'cr_1').slice(0, 80);
        let persistedCount = 0;
        if (env.DB && rows.length > 0) {
          for (const r of rows) {
            const arm = `${r.verdict}:${r.title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`;
            const dAlpha = r.reward >= 0.65 ? r.reward : 0.0;
            const dBeta = r.reward < 0.65 ? Math.max(0.1, 1 - r.reward) : 0.0;
            await env.DB.prepare(
              "INSERT INTO bandit_weights (creator_id, arm, alpha, beta, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(creator_id, arm) DO UPDATE SET alpha = alpha + ?, beta = beta + ?, updated_at = datetime('now')"
            )
              .bind(creatorId, arm, 2.0 + dAlpha, 2.0 + dBeta, dAlpha, dBeta)
              .run();
            persistedCount++;
          }
        }
        return json({ ok: true, count: rows.length, persistedCount, rows });
      }
    }

    return json({ error: 'NOT_FOUND' }, 404);
  },

  async scheduled(event, env) {
    // 24/7 Cron: Respect global Pause kill-switch before running tick
    if (await isPlatformPaused(env)) {
      return { skipped: 'PLATFORM_PAUSED' };
    }
    let summary;
    try {
      summary = await runAutonomyTick({ env, event });
    } catch (err) {
      summary = {
        mode: await getAutonomyMode(env),
        cron: event?.cron || 'cron',
        scannedChannels: 0,
        scanFailures: 0,
        outliersFound: 0,
        newOutliers: [],
        packagesCreated: 0,
        jobsQueued: 0,
        needsReview: 0,
        skipped: `TICK_ERROR: ${String(err.message || err).slice(0, 200)}`,
        results: [],
      };
    }
    let pruned = null;
    if (env.AUTO_PRUNE_UPLOADED === '1') {
      try {
        pruned = await pruneUploadedVideos(env, 7);
      } catch {
        pruned = null;
      }
    }
    if (env.TELEGRAM_OPERATOR_CHAT_ID && env.TELEGRAM_BOT_TOKEN) {
      await sendTelegramMessage(env, {
        chatId: env.TELEGRAM_OPERATOR_CHAT_ID,
        text: formatTickTelegram(summary, 'SIMPLYYTR Cron Tick'),
      });
    }
    return pruned ? { ...summary, pruned } : summary;
  },
};
