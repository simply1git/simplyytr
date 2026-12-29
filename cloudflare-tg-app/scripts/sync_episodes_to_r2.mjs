#!/usr/bin/env node
/**
 * Uploads final rendered episode MP4s + thumbnails to Cloudflare R2 (simplyytr-media)
 * and registers their exact YouTube Export Pack metadata in D1 (simplyytr-studio-db).
 *
 * Usage:
 *   node scripts/sync_episodes_to_r2.mjs [episodesDir] [--bucket=simplyytr-media] [--db=simplyytr-studio-db]
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const episodesDir = args.find((a) => !a.startsWith('--')) || 'D:\\Projects\\SIMPLYYTR\\scratch\\shorts-pipeline\\episodes';
const bucket = (args.find((a) => a.startsWith('--bucket=')) || '--bucket=simplyytr-media').split('=')[1];
const dbName = (args.find((a) => a.startsWith('--db=')) || '--db=simplyytr-studio-db').split('=')[1];
const skipUpload = args.includes('--sql-only');
const startIdx = Math.max(1, Number((args.find((a) => a.startsWith('--start=')) || '--start=1').split('=')[1]) || 1);
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';

function sqlStr(v) {
  return `'${String(v ?? '').replace(/'/g, "''")}'`;
}

function collectClips(rootDir) {
  const clips = [];
  if (!fs.existsSync(rootDir)) throw new Error(`Episodes dir not found: ${rootDir}`);
  for (const epEntry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!epEntry.isDirectory()) continue;
    const epSlug = epEntry.name;
    for (const sub of ['shorts', 'long_clips']) {
      const subDir = path.join(rootDir, epSlug, sub);
      if (!fs.existsSync(subDir)) continue;
      for (const file of fs.readdirSync(subDir)) {
        if (!file.endsWith('.mp4') || /_(orig|broll)\.mp4$/i.test(file)) continue;
        const base = file.slice(0, -4);
        const mp4Path = path.join(subDir, file);
        const thumbPath = path.join(subDir, `${base}_thumb.jpg`);
        const pkgPath = path.join(subDir, `${base}.youtube_package.json`);
        const pkg = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')) : {};
        const titles = Array.isArray(pkg.titles) ? pkg.titles : [];
        const stat = fs.statSync(mp4Path);
        const r2VideoKey = `episodes/${epSlug}/${sub}/${file}`;
        const r2ThumbKey = fs.existsSync(thumbPath) ? `episodes/${epSlug}/${sub}/${base}_thumb.jpg` : '';
        const id = `vid_${epSlug.slice(0, 12)}_${sub === 'long_clips' ? 'L' : 'S'}_${base.slice(0, 16)}`.replace(/[^a-zA-Z0-9_-]/g, '_');

        clips.push({
          id,
          creatorId: 'cr_2',
          episodeSlug: epSlug,
          clipType: sub === 'long_clips' ? 'LONG' : 'SHORT',
          title: titles[0] || base.replace(/_/g, ' '),
          altTitles: titles,
          description: pkg.description || '',
          tags: Array.isArray(pkg.tags) ? pkg.tags : [],
          hashtags: Array.isArray(pkg.hashtags) ? pkg.hashtags : [],
          mp4Path,
          thumbPath: fs.existsSync(thumbPath) ? thumbPath : '',
          r2VideoKey,
          r2ThumbKey,
          sizeBytes: stat.size,
          rightsStatus: 'VERIFY_RIGHTS',
        });
      }
    }
  }
  return clips;
}

function r2Put(key, filePath, contentType) {
  const maxAttempts = 3;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      execFileSync(
        npx,
        ['wrangler', 'r2', 'object', 'put', `${bucket}/${key}`, '--file', filePath, '--content-type', contentType, '--remote'],
        { stdio: 'pipe', shell: process.platform === 'win32' }
      );
      return;
    } catch (err) {
      if (attempt === maxAttempts) throw err;
      console.warn(`  Retry ${attempt}/${maxAttempts} for ${key}...`);
    }
  }
}

const clips = collectClips(episodesDir);
const totalMb = (clips.reduce((s, c) => s + c.sizeBytes, 0) / 1048576).toFixed(1);
console.log(`Found ${clips.length} final clips (${totalMb} MB) in ${episodesDir}`);

if (!skipUpload) {
  for (let i = startIdx - 1; i < clips.length; i++) {
    const c = clips[i];
    const mb = (c.sizeBytes / 1048576).toFixed(1);
    process.stdout.write(`[${i + 1}/${clips.length}] Uploading ${c.r2VideoKey} (${mb} MB)... `);
    r2Put(c.r2VideoKey, c.mp4Path, 'video/mp4');
    if (c.thumbPath && c.r2ThumbKey) {
      r2Put(c.r2ThumbKey, c.thumbPath, 'image/jpeg');
    }
    console.log('OK');
  }
}

const sqlLines = clips.map((c) => {
  return `INSERT INTO videos (id, creator_id, episode_slug, clip_type, title, alt_titles_json, description, tags_json, hashtags_json, r2_video_key, r2_thumb_key, size_bytes, rights_status) VALUES (${sqlStr(c.id)}, ${sqlStr(c.creatorId)}, ${sqlStr(c.episodeSlug)}, ${sqlStr(c.clipType)}, ${sqlStr(c.title)}, ${sqlStr(JSON.stringify(c.altTitles))}, ${sqlStr(c.description)}, ${sqlStr(JSON.stringify(c.tags))}, ${sqlStr(JSON.stringify(c.hashtags))}, ${sqlStr(c.r2VideoKey)}, ${sqlStr(c.r2ThumbKey)}, ${c.sizeBytes}, ${sqlStr(c.rightsStatus)}) ON CONFLICT(id) DO UPDATE SET title=excluded.title, alt_titles_json=excluded.alt_titles_json, description=excluded.description, tags_json=excluded.tags_json, hashtags_json=excluded.hashtags_json, r2_video_key=excluded.r2_video_key, r2_thumb_key=excluded.r2_thumb_key, size_bytes=excluded.size_bytes;`;
});

const tmpSql = path.join(os.tmpdir(), `simplyytr_videos_${Date.now()}.sql`);
fs.writeFileSync(tmpSql, sqlLines.join('\n') + '\n', 'utf8');
try {
  console.log(`Seeding ${clips.length} videos into D1 (${dbName})...`);
  execFileSync(
    npx,
    ['wrangler', 'd1', 'execute', dbName, '--remote', '--file', tmpSql, '--yes'],
    { stdio: 'inherit', shell: process.platform === 'win32' }
  );
  console.log(`DONE: ${clips.length} videos synced to R2 + D1!`);
} finally {
  fs.rmSync(tmpSql, { force: true });
}
