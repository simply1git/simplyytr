import fs from 'node:fs';
import { decryptSecret } from './crypto.mjs';

const CHUNK_SIZE_BYTES = 8 * 1024 * 1024; // 8 MiB (multiple of 256 KiB required by YouTube Resumable Upload)

/**
 * In-memory or DB-backed daily quota guard enforcing YouTube's 2026 100-uploads/day bucket.
 */
export class QuotaLedger {
  constructor(dailyUploadLimit = 100) {
    this.dailyUploadLimit = dailyUploadLimit;
    this.usageByDate = new Map();
  }

  _todayKey(now = new Date()) {
    return now.toISOString().slice(0, 10);
  }

  getRemainingUploads(now = new Date()) {
    const key = this._todayKey(now);
    const used = this.usageByDate.get(key) || 0;
    return Math.max(0, this.dailyUploadLimit - used);
  }

  consumeUpload(now = new Date()) {
    const key = this._todayKey(now);
    const used = this.usageByDate.get(key) || 0;
    if (used >= this.dailyUploadLimit) {
      throw new Error(`Daily YouTube videos.insert quota exhausted (${used}/${this.dailyUploadLimit}) for ${key}.`);
    }
    this.usageByDate.set(key, used + 1);
    return { dateKey: key, uploadsUsed: used + 1, uploadsRemaining: this.dailyUploadLimit - (used + 1) };
  }
}

/**
 * Exchanges an encrypted OAuth refresh token for a fresh access token.
 * Strictly scoped to the target channel — never falls back to a random channel.
 */
export async function resolveChannelAccessToken({
  encryptedRefreshToken,
  clientId = process.env.YOUTUBE_CLIENT_ID,
  clientSecret = process.env.YOUTUBE_CLIENT_SECRET,
  encryptionKey,
  fetchImpl = fetch,
}) {
  if (!encryptedRefreshToken) {
    throw new Error('Channel has no encrypted refresh token. Connect channel via /api/auth/youtube first.');
  }
  if (!clientId || !clientSecret) {
    throw new Error('YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET must be configured.');
  }

  const refreshToken = decryptSecret(encryptedRefreshToken, encryptionKey);
  const res = await fetchImpl('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }).toString(),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`OAuth token refresh failed (${res.status}): ${text}`);
  }
  const data = await res.json();
  if (!data.access_token) throw new Error('Google OAuth response missing access_token');
  return data.access_token;
}

/**
 * Builds compliant YouTube Data API v3 videos.insert metadata payload,
 * including status.containsSyntheticMedia and optional scheduled publishAt.
 */
export function buildVideoInsertMetadata({
  title,
  description,
  tags = [],
  categoryId = '22',
  privacyStatus = 'private',
  scheduledPublishAt = null,
  containsSyntheticMedia = true,
  defaultLanguage = 'en',
}) {
  const status = {
    privacyStatus: scheduledPublishAt ? 'private' : privacyStatus,
    selfDeclaredMadeForKids: false,
    containsSyntheticMedia: Boolean(containsSyntheticMedia),
  };
  if (scheduledPublishAt) {
    status.publishAt = new Date(scheduledPublishAt).toISOString();
  }

  return {
    snippet: {
      title: String(title || '').slice(0, 100),
      description: String(description || '').slice(0, 5000),
      tags: Array.isArray(tags) ? tags.slice(0, 30) : [],
      categoryId,
      defaultLanguage,
    },
    status,
  };
}

/**
 * Uploads a local video file via YouTube Resumable Upload in 8 MiB chunks (zero full-file RAM buffering).
 */
export async function uploadVideoResumable({
  filePath,
  accessToken,
  metadata,
  quotaLedger,
  fetchImpl = fetch,
}) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Video file not found: ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  const totalBytes = stat.size;
  if (totalBytes <= 0) throw new Error('Cannot upload empty video file');

  if (quotaLedger) quotaLedger.consumeUpload();

  // 1. Initiate Resumable Upload Session
  const initRes = await fetchImpl(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(totalBytes),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify(metadata),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text();
    throw new Error(`Resumable upload init failed (${initRes.status}): ${errText}`);
  }

  const uploadUrl = initRes.headers.get('location');
  if (!uploadUrl) throw new Error('YouTube did not return a resumable upload Location header');

  // 2. Stream file in 8 MiB chunks (no full-file fs.readFileSync OOM)
  const fd = fs.openSync(filePath, 'r');
  let offset = 0;
  let finalResponseData = null;

  try {
    while (offset < totalBytes) {
      const length = Math.min(CHUNK_SIZE_BYTES, totalBytes - offset);
      const chunk = Buffer.allocUnsafe(length);
      fs.readSync(fd, chunk, 0, length, offset);
      const end = offset + length - 1;

      const putRes = await fetchImpl(uploadUrl, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Length': String(length),
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${offset}-${end}/${totalBytes}`,
        },
        body: chunk,
      });

      if (putRes.status === 308) {
        // Chunk accepted, continue
        offset += length;
        continue;
      }
      if (putRes.ok) {
        finalResponseData = await putRes.json();
        offset = totalBytes;
        break;
      }
      const errBody = await putRes.text();
      throw new Error(`Chunk upload failed at byte ${offset} (${putRes.status}): ${errBody}`);
    }
  } finally {
    fs.closeSync(fd);
  }

  return {
    youtubeVideoId: finalResponseData?.id || null,
    youtubeUrl: finalResponseData?.id ? `https://www.youtube.com/watch?v=${finalResponseData.id}` : null,
    containsSyntheticMedia: Boolean(metadata.status.containsSyntheticMedia),
    bytesUploaded: totalBytes,
  };
}
