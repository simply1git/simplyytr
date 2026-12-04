/**
 * SIMPLYYTR 2.2 — Cloud 24/7 Readiness & Packaging Unit Verification Suite
 *
 * Verifies:
 * 1. r2Storage optional configuration checks & graceful unconfigured fallback
 * 2. youtubePublisher loadMediaBuffer confinement & local podcast MP4 loading
 * 3. youtubePublisher refreshYouTubeAccessToken & resolveValidYouTubeAccessToken (mocked fetch)
 * 4. /api/cron/publish fail-closed authentication guard (verifyAuth)
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { isR2Configured, uploadLocalFileToR2 } from '../../apps/web/src/app/api/lib/r2Storage.ts';
import {
  loadMediaBuffer,
  refreshYouTubeAccessToken,
  resolveValidYouTubeAccessToken,
} from '../../apps/web/src/app/api/lib/youtubePublisher.ts';
import { POST as cronPublishPost, GET as cronPublishGet } from '../../apps/web/src/app/api/cron/publish/route.ts';

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(`    ${err.stack || err.message}`);
    failed++;
  }
}

console.log('===============================================================');
console.log(' SIMPLYYTR 2.2 — Cloud 24/7 Readiness & OAuth Verification');
console.log('===============================================================\n');

const origEnv = {
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME,
  YOUTUBE_CLIENT_ID: process.env.YOUTUBE_CLIENT_ID,
  YOUTUBE_CLIENT_SECRET: process.env.YOUTUBE_CLIENT_SECRET,
  YOUTUBE_REFRESH_TOKEN: process.env.YOUTUBE_REFRESH_TOKEN,
  YOUTUBE_ACCESS_TOKEN: process.env.YOUTUBE_ACCESS_TOKEN,
  PIPELINE_SECRET: process.env.PIPELINE_SECRET,
};

try {
  // ─── Group 1: Optional R2 Storage ──────────────────────────
  console.log('[Group 1: Optional Cloudflare R2 Helper]');

  await runTest('isR2Configured returns false when R2 vars are placeholder or missing', () => {
    process.env.R2_ACCOUNT_ID = 'your_cloudflare_account_id';
    process.env.R2_ACCESS_KEY_ID = 'your_r2_access_key_id';
    process.env.R2_SECRET_ACCESS_KEY = 'your_r2_secret_access_key';
    process.env.R2_BUCKET_NAME = 'youtubbot-assets';
    assert.strictEqual(isR2Configured(), false);
  });

  await runTest('isR2Configured returns true only when non-placeholder keys are supplied', () => {
    process.env.R2_ACCOUNT_ID = 'acc_real_12345';
    process.env.R2_ACCESS_KEY_ID = 'key_real_12345';
    process.env.R2_SECRET_ACCESS_KEY = 'sec_real_12345';
    process.env.R2_BUCKET_NAME = 'simplyytr-prod';
    assert.strictEqual(isR2Configured(), true);
  });

  await runTest('uploadLocalFileToR2 degrades gracefully when unconfigured', async () => {
    delete process.env.R2_ACCOUNT_ID;
    const res = await uploadLocalFileToR2('nonexistent.mp4', 'test/nonexistent.mp4');
    assert.strictEqual(res.uploaded, false);
    assert.strictEqual(res.url, null);
    assert.strictEqual(res.error, 'R2_UNCONFIGURED');
  });

  // ─── Group 2: Media Buffer Confinement & Loading ───────────
  console.log('\n[Group 2: Media Resolution & Path Traversal Confinement]');

  await runTest('loadMediaBuffer rejects directory traversal filenames', async () => {
    await assert.rejects(
      () => loadMediaBuffer('/api/pipeline/podcast/media?type=short&file=../../.env'),
      /Unsafe media filename/
    );
  });

  await runTest('loadMediaBuffer loads existing rendered podcast Short MP4 safely', async () => {
    const sampleMp4 = path.resolve(
      process.cwd(),
      'scratch/shorts-pipeline/episodes/how_did_a_homeless_13_year_old_become_co/shorts/short_001_how_did_a_ho.mp4'
    );
    if (!fs.existsSync(sampleMp4)) {
      throw new Error(`Expected DOAC sample MP4 missing at ${sampleMp4}`);
    }
    const loaded = await loadMediaBuffer(
      '/api/pipeline/podcast/media?type=short&file=short_001_how_did_a_ho.mp4&episodeId=how_did_a_homeless_13_year_old_become_co'
    );
    assert.strictEqual(loaded.contentType, 'video/mp4');
    assert.ok(loaded.buffer.byteLength > 100000);
  });

  // ─── Group 3: YouTube OAuth 2.0 Refresh Token Exchange ─────
  console.log('\n[Group 3: OAuth 2.0 24/7 Refresh Token Flow]');

  await runTest('resolveValidYouTubeAccessToken returns null when no credentials exist', async () => {
    delete process.env.YOUTUBE_CLIENT_ID;
    delete process.env.YOUTUBE_CLIENT_SECRET;
    delete process.env.YOUTUBE_REFRESH_TOKEN;
    delete process.env.YOUTUBE_ACCESS_TOKEN;
    const tok = await resolveValidYouTubeAccessToken({});
    assert.strictEqual(tok, null);
  });

  await runTest('refreshYouTubeAccessToken exchanges refresh_token via Google OAuth endpoint', async () => {
    process.env.YOUTUBE_CLIENT_ID = 'test-client-id';
    process.env.YOUTUBE_CLIENT_SECRET = 'test-client-secret';
    process.env.YOUTUBE_REFRESH_TOKEN = '1//test-refresh-token';

    const origFetch = globalThis.fetch;
    let calledUrl = '';
    globalThis.fetch = async (url, init) => {
      calledUrl = String(url);
      assert.strictEqual(init?.method, 'POST');
      assert.ok(String(init?.body || '').includes('grant_type=refresh_token'));
      return new Response(JSON.stringify({ access_token: 'ya29.fresh_24_7_token' }), { status: 200 });
    };

    try {
      const refreshed = await refreshYouTubeAccessToken('1//test-refresh-token');
      assert.strictEqual(calledUrl, 'https://oauth2.googleapis.com/token');
      assert.strictEqual(refreshed, 'ya29.fresh_24_7_token');

      const resolved = await resolveValidYouTubeAccessToken();
      assert.strictEqual(resolved, 'ya29.fresh_24_7_token');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // ─── Group 4: Scheduled Cloud Publish Auth Guard ───────────
  console.log('\n[Group 4: /api/cron/publish Fail-Closed Authentication Guard]');

  await runTest('GET & POST /api/cron/publish reject unauthenticated callers with 401', async () => {
    process.env.PIPELINE_SECRET = 'test_cloud_cron_secret_32_characters_minimum';
    const unauthGet = new NextRequest('http://localhost:3000/api/cron/publish', { method: 'GET' });
    const resGet = await cronPublishGet(unauthGet);
    assert.strictEqual(resGet.status, 401);

    const unauthPost = new NextRequest('http://localhost:3000/api/cron/publish', { method: 'POST' });
    const resPost = await cronPublishPost(unauthPost);
    assert.strictEqual(resPost.status, 401);
  });
} finally {
  for (const [k, v] of Object.entries(origEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

console.log('\n===============================================================');
console.log(` Summary: ${passed} passed, ${failed} failed`);
console.log('===============================================================');
if (failed > 0) process.exit(1);
