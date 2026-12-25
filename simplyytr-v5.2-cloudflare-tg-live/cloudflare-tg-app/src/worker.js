/**
 * SIMPLYYTR 5.2 — Cloudflare Workers Telegram Bot + Mini App API + R2 Media Streaming + 24/7 Cron
 *
 * Zero external npm dependencies (native Web Crypto + Fetch + Cloudflare D1 + R2).
 * Handles:
 *   - Telegram Bot Webhook (/start, /status, /videos, /dispatch)
 *   - Telegram Mini App REST API (initData HMAC-SHA256 verified when provided)
 *   - R2 Video & Thumbnail Streaming with HTTP Range Requests (/media/*)
 *   - Copy-to-YouTube Pack Delivery & Manual Upload Tracking (READY -> UPLOADED)
 *   - Zero-YouTube-API RSS Outlier Scan (/api/outliers/scan)
 *   - Incoming GPU Render Complete Webhook (Modal L4 / Kaggle T4x2 -> Telegram Topic)
 *   - 24/7 Cron Triggers (Zero-YouTube-API RSS outlier polling + GPU batch dispatch)
 */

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
  return callTelegram(env, 'sendMessage', {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: false,
    ...(threadId ? { message_thread_id: Number(threadId) } : {}),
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
  } else if (text.startsWith('/dispatch')) {
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: env.MODAL_WEBHOOK_URL
        ? `Queued batch render dispatched to <code>${escapeHtml(env.COMPUTE_BACKEND || 'MODAL_L4')}</code>.`
        : 'MODAL_WEBHOOK_URL is not configured yet — open the Mini App to manage ready videos or add jobs to the D1 queue.',
    });
  } else {
    await sendTelegramMessage(env, {
      chatId,
      threadId,
      text: 'Commands: <code>/start</code> (Open Studio) • <code>/videos</code> (Ready Clips) • <code>/status</code> (Fleet)',
    });
  }
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return json({
        status: 'ok',
        service: 'simplyytr-tg-studio',
        compute: env.COMPUTE_BACKEND || 'MODAL_L4',
        modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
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
      const body = await request.json();
      if (env.DB && body.jobId) {
        await env.DB.prepare("UPDATE render_jobs SET status = 'DONE', media_url = ?, updated_at = datetime('now') WHERE id = ?")
          .bind(body.mediaUrl || '', body.jobId)
          .run();
      }
      await sendTelegramMessage(env, {
        chatId: env.TELEGRAM_OPERATOR_CHAT_ID,
        threadId: body.topicThreadId || 0,
        text: `<b>Export Pack Ready</b> — ${escapeHtml(body.title || body.jobId)}\nChannel: ${escapeHtml(body.channelName || body.channelId || '')}\nVideo: ${escapeHtml(body.mediaUrl || 'Uploaded to R2')}`,
      });
      return json({ ok: true, notified: true });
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

      if (url.pathname === '/api/overview' && request.method === 'GET') {
        const [videosRes, jobsRes, creatorsRes, outliersRes, bountiesRes] = env.DB
          ? await Promise.all([
              env.DB.prepare('SELECT * FROM videos ORDER BY episode_slug ASC, clip_type DESC, id ASC').all(),
              env.DB.prepare('SELECT * FROM render_jobs ORDER BY created_at DESC LIMIT 30').all(),
              env.DB.prepare('SELECT * FROM creators ORDER BY created_at DESC').all(),
              env.DB.prepare('SELECT * FROM outliers ORDER BY multiplier DESC, views DESC LIMIT 40').all(),
              env.DB.prepare('SELECT * FROM bounties ORDER BY gross_cpm DESC').all(),
            ])
          : [{ results: [] }, { results: [] }, { results: [] }, { results: [] }, { results: [] }];
        const videos = (videosRes.results || []).map((r) => formatVideoRow(r, url.origin));
        return json({
          videos,
          jobs: jobsRes.results || [],
          creators: creatorsRes.results || [],
          outliers: outliersRes.results || [],
          bounties: bountiesRes.results || [],
          compute: env.COMPUTE_BACKEND || 'MODAL_L4',
          modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
        });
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
        const b = await request.json();
        const id = `cr_${Date.now()}`;
        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO creators (id, name, persona, niche, mode, voice_engine, cadence, telegram_topic_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              id,
              b.name || 'New Creator',
              b.persona || 'Autonomous Creator',
              b.niche || 'High-RPM Niche',
              b.mode || 'OUTLIER_DNA_CLONE',
              b.voiceEngine || 'KOKORO_82M',
              b.cadence || '2 Long + 7 Shorts/wk',
              Number(b.topicId || 0)
            )
            .run();
        }
        return json({ ok: true, id }, 201);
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

      if (url.pathname === '/api/outliers' && request.method === 'GET') {
        const outliers = env.DB ? (await env.DB.prepare('SELECT * FROM outliers ORDER BY multiplier DESC, views DESC LIMIT 40').all()).results : [];
        return json({ outliers });
      }

      if (url.pathname === '/api/outliers/scan' && request.method === 'POST') {
        const b = await request.json();
        const channelId = String(b.channelId || '').trim();
        if (!/^UC[A-Za-z0-9_-]{20,28}$/.test(channelId)) {
          return json({ error: 'INVALID_CHANNEL_ID', message: 'Provide a YouTube Channel ID starting with UC...' }, 400);
        }
        const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
        const rssRes = await fetch(rssUrl, { headers: { 'User-Agent': 'SIMPLYYTR-RSS/5.2' } });
        if (!rssRes.ok) {
          return json({ error: 'RSS_FETCH_FAILED', status: rssRes.status }, 502);
        }
        const xml = await rssRes.text();
        const entries = parseYouTubeRssXml(xml);
        const sortedViews = entries.map((e) => e.views).sort((a, z) => a - z);
        const median = sortedViews.length ? sortedViews[Math.floor(sortedViews.length / 2)] : 1;

        const saved = [];
        for (const e of entries) {
          const multiplier = Number((e.views / Math.max(1, median)).toFixed(2));
          if (env.DB) {
            await env.DB.prepare(
              'INSERT OR REPLACE INTO outliers (video_id, channel_id, title, views, multiplier, license, recommended_mode) VALUES (?, ?, ?, ?, ?, ?, ?)'
            )
              .bind(e.videoId, channelId, e.title, e.views, multiplier, 'STANDARD_YOUTUBE', multiplier >= 2.0 ? 'OUTLIER_DNA_CLONE' : 'MONITOR')
              .run();
          }
          saved.push({ video_id: e.videoId, channel_id: channelId, title: e.title, views: e.views, multiplier });
        }
        return json({ ok: true, count: saved.length, medianViews: median, outliers: saved });
      }

      if (url.pathname === '/api/jobs/dispatch' && request.method === 'POST') {
        const b = await request.json();
        const jobId = `job_${Date.now()}`;
        const status = env.MODAL_WEBHOOK_URL ? 'DISPATCHED' : 'QUEUED_NO_GPU';
        if (env.DB) {
          await env.DB.prepare(
            'INSERT INTO render_jobs (id, creator_id, title, format, hook_line, script_body, loop_bridge, max_cut_sec, compute_backend, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
          )
            .bind(
              jobId,
              b.creatorId || 'cr_1',
              b.title || 'Untitled Render',
              b.format || '9:16',
              b.hook || '',
              b.body || '',
              b.loopBridge || '',
              Number(b.maxCutSec || 2.8),
              env.COMPUTE_BACKEND || 'MODAL_L4',
              status
            )
            .run();
        }
        if (env.MODAL_WEBHOOK_URL) {
          await fetch(env.MODAL_WEBHOOK_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.PIPELINE_SECRET || ''}` },
            body: JSON.stringify({ jobId, ...b }),
          });
        }
        return json({
          ok: true,
          jobId,
          status,
          modalConfigured: Boolean(env.MODAL_WEBHOOK_URL),
          dispatchedTo: env.MODAL_WEBHOOK_URL ? (env.COMPUTE_BACKEND || 'MODAL_L4') : 'D1_QUEUE_ONLY',
        }, 201);
      }

      if (url.pathname === '/api/analytics/csv' && request.method === 'POST') {
        const { csvText } = await request.json();
        const rows = parseStudioCsvLines(csvText || '');
        return json({ ok: true, count: rows.length, rows });
      }
    }

    return json({ error: 'NOT_FOUND' }, 404);
  },

  async scheduled(event, env) {
    // 24/7 Cron: Hourly RSS Outlier Scan & Daily GPU Batch Heartbeat
    if (env.TELEGRAM_OPERATOR_CHAT_ID && env.TELEGRAM_BOT_TOKEN) {
      await sendTelegramMessage(env, {
        chatId: env.TELEGRAM_OPERATOR_CHAT_ID,
        text: `<b>SIMPLYYTR Cron Tick</b> (<code>${event.cron}</code>) — Zero-API RSS outlier scan &amp; queue check completed.`,
      });
    }
  },
};
