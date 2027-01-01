/**
 * Official YouTube Data API v3 Native Publisher (SIMPLYYTR Cloud + Local Ready)
 * Supports:
 * 1. Automatic OAuth 2.0 refresh_token -> access_token exchange (24/7 unattended uploads).
 * 2. PostgreSQL Channel refreshToken lookup or env YOUTUBE_REFRESH_TOKEN / YOUTUBE_ACCESS_TOKEN.
 * 3. Cloudflare R2 HTTPS URLs, /api/pipeline/podcast/media?... paths, and /api/media/... local files.
 * 4. Optional custom thumbnail upload and pinned comment insertion.
 */
import fs from 'node:fs';
import path from 'node:path';
import { URL } from 'node:url';
import { prisma } from './utils';

export interface YouTubePublishOptions {
  videoUrl: string;
  thumbnailUrl?: string;
  title: string;
  description: string;
  tags: string[];
  pinnedCommentText?: string;
  privacyStatus?: 'public' | 'unlisted' | 'private';
  scheduledPublishTime?: string;
  channelAccessToken?: string;
  channelRefreshToken?: string;
  categoryId?: string;
  /** YouTube altered/synthetic content disclosure (default true for AI-generated media). */
  containsSyntheticMedia?: boolean;
  /** COPPA declaration; must reflect the actual audience. Defaults to false (not made for kids). */
  selfDeclaredMadeForKids?: boolean;
}

export interface PublishResult {
  success: boolean;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  pinnedCommentId?: string;
  error?: string;
}

function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, 'scratch', 'shorts-pipeline'))) return cwd;
  const up2 = path.resolve(cwd, '..', '..');
  if (fs.existsSync(path.join(up2, 'scratch', 'shorts-pipeline'))) return up2;
  return up2;
}

/**
 * Resolves either remote HTTP(S) artifact URLs or sandboxed local SIMPLYYTR media endpoints.
 */
export async function loadMediaBuffer(mediaUrlOrPath: string): Promise<{ buffer: ArrayBuffer; contentType: string }> {
  const trimmed = (mediaUrlOrPath || '').trim();
  if (!trimmed) {
    throw new Error('Empty media URL or path');
  }

  // 1. Remote HTTPS / HTTP (e.g. Cloudflare R2 CDN URL)
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    const res = await fetch(trimmed);
    if (!res.ok) {
      throw new Error(`Failed to fetch media binary from ${trimmed} (${res.status})`);
    }
    const contentType = res.headers.get('content-type') || 'video/mp4';
    return { buffer: await res.arrayBuffer(), contentType };
  }

  const repoRoot = resolveRepoRoot();
  const safeFileRegex = /^[a-zA-Z0-9_-]+\.(mp4|jpg|jpeg|png|webp)$/;

  // 2. Podcast studio media URL: /api/pipeline/podcast/media?type=short|long&file=...&episodeId=...
  if (trimmed.startsWith('/api/pipeline/podcast/media')) {
    const parsed = new URL(trimmed, 'http://localhost');
    const type = parsed.searchParams.get('type') || 'short';
    const file = parsed.searchParams.get('file') || '';
    const episodeId = parsed.searchParams.get('episodeId') || '';

    if (!safeFileRegex.test(file)) {
      throw new Error(`Unsafe media filename: ${file}`);
    }

    const pipelineDir = path.resolve(repoRoot, 'scratch', 'shorts-pipeline');
    const candidateDirs: string[] = [];
    if (episodeId) {
      candidateDirs.push(path.resolve(pipelineDir, 'episodes', episodeId, type === 'long' ? 'long_clips' : 'shorts'));
    }
    candidateDirs.push(path.resolve(pipelineDir, type === 'long' ? 'output/long_clips' : 'output_10outof10'));

    for (const dir of candidateDirs) {
      const candidate = path.resolve(dir, file);
      if (fs.existsSync(candidate)) {
        const realTarget = fs.realpathSync(candidate);
        const normalizedBase = path.normalize(path.resolve(dir)).toLowerCase();
        if (!path.normalize(realTarget).toLowerCase().startsWith(normalizedBase)) {
          throw new Error('Media path escapes allowed episode directory');
        }
        const buf = fs.readFileSync(realTarget);
        const ext = path.extname(file).toLowerCase();
        return {
          buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          contentType: ext === '.mp4' ? 'video/mp4' : ext === '.png' ? 'image/png' : 'image/jpeg',
        };
      }
    }
    throw new Error(`Podcast media file not found on disk: ${file}`);
  }

  // 3. Topic worker /api/media/<filename>
  if (trimmed.startsWith('/api/media/')) {
    const cleanName = path.basename(trimmed.split('?')[0]);
    if (!safeFileRegex.test(cleanName)) {
      throw new Error(`Unsafe worker media filename: ${cleanName}`);
    }
    const processedDir = path.resolve(repoRoot, 'storage', 'processed');
    const candidate = path.resolve(processedDir, cleanName);
    if (!fs.existsSync(candidate)) {
      throw new Error(`Worker media file not found: ${candidate}`);
    }
    const realTarget = fs.realpathSync(candidate);
    if (!path.normalize(realTarget).toLowerCase().startsWith(path.normalize(processedDir).toLowerCase())) {
      throw new Error('Media path escapes processed directory');
    }
    const buf = fs.readFileSync(realTarget);
    const ext = path.extname(cleanName).toLowerCase();
    return {
      buffer: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
      contentType: ext === '.mp4' ? 'video/mp4' : 'image/jpeg',
    };
  }

  throw new Error(`Unsupported media URL scheme: ${trimmed}`);
}

/**
 * Exchanges a Google OAuth 2.0 refresh token for a fresh short-lived access token.
 */
export async function refreshYouTubeAccessToken(refreshToken: string): Promise<string | null> {
  const clientId = process.env.YOUTUBE_CLIENT_ID?.trim();
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret || !refreshToken) return null;

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn(`[YouTubePublisher] Refresh token exchange failed (${res.status}): ${errText}`);
    return null;
  }

  const data = await res.json();
  return data.access_token || null;
}

/**
 * Obtains a valid access token for 24/7 publishing using:
 *  explicit option -> OAuth refresh token (env or PostgreSQL Channel) -> YOUTUBE_ACCESS_TOKEN.
 */
export async function resolveValidYouTubeAccessToken(options?: {
  channelAccessToken?: string;
  channelRefreshToken?: string;
}): Promise<string | null> {
  if (options?.channelAccessToken?.trim()) {
    return options.channelAccessToken.trim();
  }

  // Prefer refresh token flow so 24/7 scheduled uploads never break on 1-hour expiry
  const envRefresh = options?.channelRefreshToken?.trim() || process.env.YOUTUBE_REFRESH_TOKEN?.trim();
  let dbChannelId: string | null = null;
  let dbRefresh: string | null = null;
  let dbAccess: string | null = null;

  if (!envRefresh) {
    try {
      const connectedChannel = await prisma.channel.findFirst({
        where: { refreshToken: { not: null } },
        orderBy: { updatedAt: 'desc' },
      });
      if (connectedChannel) {
        dbChannelId = connectedChannel.id;
        dbRefresh = connectedChannel.refreshToken;
        dbAccess = connectedChannel.accessToken;
      }
    } catch {
      // Non-fatal if running without DB in isolated unit tests
    }
  }

  const refreshToUse = envRefresh || dbRefresh;
  if (refreshToUse) {
    const fresh = await refreshYouTubeAccessToken(refreshToUse);
    if (fresh) {
      if (dbChannelId) {
        try {
          await prisma.channel.update({ where: { id: dbChannelId }, data: { accessToken: fresh } });
        } catch {
          // Non-fatal
        }
      }
      return fresh;
    }
  }

  const directToken = process.env.YOUTUBE_ACCESS_TOKEN?.trim() || dbAccess?.trim() || null;
  return directToken || null;
}

/**
 * Publishes a video via YouTube Data API v3 Resumable Upload protocol.
 */
export async function publishToYouTubeDataApi(options: YouTubePublishOptions): Promise<PublishResult> {
  const accessToken = await resolveValidYouTubeAccessToken({
    channelAccessToken: options.channelAccessToken,
    channelRefreshToken: options.channelRefreshToken,
  });

  if (!accessToken) {
    console.warn('[YouTubePublisher] No YOUTUBE_ACCESS_TOKEN provided. Online publishing is disabled or unconfigured.');
    return {
      success: false,
      error: 'YOUTUBE_ACCESS_TOKEN or valid OAuth refresh credentials not configured. Connect YouTube OAuth first.',
    };
  }

  try {
    // 1. Load video binary stream (R2 HTTPS URL or local storage/episode path)
    const { buffer: videoBuffer } = await loadMediaBuffer(options.videoUrl);

    // 2. Initiate Resumable Upload with YouTube API
    const metadata: any = {
      snippet: {
        title: options.title.substring(0, 100),
        description: options.description.substring(0, 5000),
        tags: (options.tags || []).slice(0, 30),
        categoryId: options.categoryId || '22',
        defaultLanguage: 'en',
      },
      status: {
        privacyStatus: options.privacyStatus || 'public',
        selfDeclaredMadeForKids: options.selfDeclaredMadeForKids ?? false,
        // Required disclosure for realistic altered/synthetic content on YouTube.
        containsSyntheticMedia: options.containsSyntheticMedia ?? true,
      },
    };
    if (options.scheduledPublishTime) {
      metadata.status.publishAt = options.scheduledPublishTime;
      metadata.status.privacyStatus = 'private';
    }

    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status,contentDetails',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': videoBuffer.byteLength.toString(),
          'X-Upload-Content-Type': 'video/mp4',
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!initRes.ok) {
      const err = await initRes.text();
      throw new Error(`YouTube API upload initialization failed: ${err}`);
    }

    const uploadUrl = initRes.headers.get('Location');
    if (!uploadUrl) {
      throw new Error('YouTube did not return a resumable Location upload URL');
    }

    // 3. Upload the binary data
    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'video/mp4' },
      body: videoBuffer,
    });

    if (!uploadRes.ok) {
      const err = await uploadRes.text();
      throw new Error(`YouTube binary upload failed: ${err}`);
    }

    const uploadedData = await uploadRes.json();
    const videoId = uploadedData.id;
    console.log(`[YouTubePublisher] Video successfully published: ID=${videoId}`);

    // 4. Set Custom Thumbnail if provided
    if (options.thumbnailUrl && videoId) {
      try {
        const { buffer: thumbBuffer, contentType: thumbType } = await loadMediaBuffer(options.thumbnailUrl);
        const thumbRes = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${videoId}`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': thumbType || 'image/jpeg',
          },
          body: thumbBuffer,
        });
        if (thumbRes.ok) {
          console.log(`[YouTubePublisher] Thumbnail uploaded for ${videoId}`);
        } else {
          console.warn(`[YouTubePublisher] Thumbnail upload rejected (${thumbRes.status}): ${await thumbRes.text().catch(() => '')}`);
        }
      } catch (thumbErr) {
        console.warn(`[YouTubePublisher] Thumbnail upload non-fatal error: ${thumbErr}`);
      }
    }

    // 5. Post Pinned Comment / First Comment
    let commentId: string | undefined;
    if (options.pinnedCommentText && videoId) {
      try {
        const commentRes = await fetch('https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            snippet: {
              videoId,
              topLevelComment: {
                snippet: {
                  textOriginal: options.pinnedCommentText,
                },
              },
            },
          }),
        });

        if (commentRes.ok) {
          const commentData = await commentRes.json();
          commentId = commentData.id;
          console.log(`[YouTubePublisher] First comment posted (not auto-pinned; YouTube Data API has no pin endpoint): ${commentId}`);
        } else {
          console.warn(`[YouTubePublisher] First comment rejected (${commentRes.status}): ${await commentRes.text().catch(() => '')}`);
        }
      } catch (commentErr) {
        console.warn(`[YouTubePublisher] Comment post non-fatal error: ${commentErr}`);
      }
    }

    return {
      success: true,
      youtubeVideoId: videoId,
      youtubeUrl: `https://youtube.com/watch?v=${videoId}`,
      pinnedCommentId: commentId,
    };
  } catch (err: any) {
    console.error('[YouTubePublisher] Critical Error:', err);
    return {
      success: false,
      error: String(err.message || err),
    };
  }
}
