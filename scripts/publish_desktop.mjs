#!/usr/bin/env node
/**
 * SIMPLYYTR 5.2 — Desktop YouTube Publisher CLI (Zero-Stealth, Policy-Compliant)
 *
 * Modes:
 *   --mode=browser  (default) Assisted studio.youtube.com helper: downloads the
 *                   ready MP4 from R2, prints exact Copy-to-YouTube metadata,
 *                   attribution, and synthetic-media disclosure reminder.
 *
 *   --mode=api      Headless official YouTube Data API v3 resumable upload
 *                   using @simplyytr/core (requires YOUTUBE_ACCESS_TOKEN env
 *                   var). Marks the video UPLOADED in D1 on success.
 *
 * Usage examples:
 *   node scripts/publish_desktop.mjs --list
 *   node scripts/publish_desktop.mjs --video-id=vid_job_1798796714211 --mode=browser --dry-run
 *   node scripts/publish_desktop.mjs --video-id=vid_job_1798796714211 --mode=api --privacy=private
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  QuotaLedger,
  buildVideoInsertMetadata,
  uploadVideoResumable,
} from '../packages/core/src/index.mjs';

function parseArgs(argv) {
  const out = { mode: 'browser', privacy: 'private', dryRun: false, list: false };
  for (const a of argv) {
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--list') out.list = true;
    else if (a.startsWith('--mode=')) out.mode = a.slice(7).toLowerCase();
    else if (a.startsWith('--video-id=')) out.videoId = a.slice(11).trim();
    else if (a.startsWith('--privacy=')) out.privacy = a.slice(10).trim().toLowerCase();
    else if (a.startsWith('--worker-url=')) out.workerUrl = a.slice(13).replace(/\/+$/, '');
    else if (a.startsWith('--schedule=')) out.scheduleAt = a.slice(11).trim();
  }
  return out;
}

export function buildAssistedUploadSheet(video, localMp4Path = '') {
  const hashtags = Array.isArray(video.hashtags) ? video.hashtags.join(' ') : '';
  const tags = Array.isArray(video.tags) ? video.tags.join(', ') : '';
  const lines = [
    '============================================================',
    'SIMPLYYTR 5.2 — ASSISTED YOUTUBE STUDIO UPLOAD PACK',
    '============================================================',
    `Video ID:       ${video.id}`,
    `Format:         ${video.clipType}`,
    `Rights Status:  ${video.rightsStatus}`,
    `Size:           ${((video.sizeBytes || 0) / 1048576).toFixed(2)} MB`,
    localMp4Path ? `Local MP4:      ${localMp4Path}` : `Download URL:   ${video.downloadUrl}`,
    `Studio Upload:  https://studio.youtube.com`,
    '------------------------------------------------------------',
    `TITLE:\n${video.title}`,
    '------------------------------------------------------------',
    `DESCRIPTION:\n${video.description || ''}${hashtags ? `\n\n${hashtags}` : ''}`,
    '------------------------------------------------------------',
    `TAGS:\n${tags}`,
    '------------------------------------------------------------',
    'CHECKLIST:',
    '  [ ] Verify rights & attribution lines (no third-party evasion).',
    '  [ ] Set "Altered or synthetic content" disclosure if AI voice/visuals used.',
    '  [ ] After upload, mark UPLOADED via Mini App or POST /api/videos/status.',
    '============================================================',
  ];
  return lines.join('\n');
}

async function downloadToTemp(url, outPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const workerUrl = (args.workerUrl || process.env.SIMPLYYTR_WORKER_URL || 'https://simplyytr-tg-studio.etlabcode.workers.dev').replace(/\/+$/, '');
  const pipelineSecret = (process.env.PIPELINE_SECRET || '').trim();
  const headers = pipelineSecret ? { Authorization: `Bearer ${pipelineSecret}` } : {};

  const listRes = await fetch(`${workerUrl}/api/videos`, { headers });
  if (!listRes.ok) throw new Error(`Failed to fetch videos (${listRes.status})`);
  const { videos = [] } = await listRes.json();

  if (args.list) {
    const ready = videos.filter((v) => v.youtubeStatus !== 'UPLOADED');
    console.log(`Found ${videos.length} total videos (${ready.length} READY):`);
    for (const v of ready.slice(0, 25)) {
      console.log(`  - ${v.id} [${v.clipType}] ${((v.sizeBytes || 0) / 1048576).toFixed(1)}MB | ${v.rightsStatus} | ${v.title}`);
    }
    return;
  }

  const video = args.videoId
    ? videos.find((v) => v.id === args.videoId)
    : videos.find((v) => v.youtubeStatus !== 'UPLOADED');
  if (!video) throw new Error(args.videoId ? `Video not found: ${args.videoId}` : 'No READY videos available.');

  if (args.mode === 'browser') {
    let localPath = '';
    if (!args.dryRun && video.downloadUrl) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_pub_'));
      localPath = path.join(tmpDir, `${video.id}.mp4`);
      const bytes = await downloadToTemp(video.downloadUrl, localPath);
      console.log(`Downloaded ${bytes} bytes -> ${localPath}`);
    }
    console.log(buildAssistedUploadSheet(video, localPath));
    return;
  }

  if (args.mode === 'api') {
    const accessToken = (process.env.YOUTUBE_ACCESS_TOKEN || '').trim();
    const containsSyntheticMedia = String(video.rightsStatus || '').includes('SYNTHETIC') || String(video.description || '').toLowerCase().includes('ai-assisted');
    const metadata = buildVideoInsertMetadata({
      title: video.title,
      description: `${video.description || ''}${Array.isArray(video.hashtags) && video.hashtags.length ? `\n\n${video.hashtags.join(' ')}` : ''}`,
      tags: Array.isArray(video.tags) ? video.tags : [],
      privacyStatus: args.privacy,
      containsSyntheticMedia,
      scheduledPublishAt: args.scheduleAt || undefined,
    });

    if (args.dryRun) {
      console.log(JSON.stringify({ dryRun: true, mode: 'api', videoId: video.id, metadata }, null, 2));
      return;
    }

    if (!accessToken) {
      throw new Error('Missing YOUTUBE_ACCESS_TOKEN env var for --mode=api. Use --mode=browser or --dry-run instead.');
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_api_'));
    const localPath = path.join(tmpDir, `${video.id}.mp4`);
    try {
      await downloadToTemp(video.downloadUrl, localPath);
      const ledger = new QuotaLedger(100);
      const uploaded = await uploadVideoResumable({
        filePath: localPath,
        accessToken,
        metadata,
        quotaLedger: ledger,
      });
      const ytUrl = `https://www.youtube.com/watch?v=${uploaded.youtubeVideoId}`;
      console.log(`UPLOADED: ${ytUrl} (remaining daily quota: ${ledger.getRemainingUploads()})`);
      await fetch(`${workerUrl}/api/videos/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ id: video.id, youtubeStatus: 'UPLOADED', youtubeUrl: ytUrl }),
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    return;
  }

  throw new Error(`Unsupported --mode=${args.mode}. Expected "browser" or "api".`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch((err) => {
    console.error('publish_desktop error:', err.message);
    process.exit(1);
  });
}
