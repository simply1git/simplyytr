/**
 * SIMPLYYTR 24/7 Cloud Autonomous Daemon (VPS / Docker / Server Mode)
 *
 * Eliminates laptop dependency by running continuously on any Linux/Windows host or Docker container:
 *   1. Polls & renders SCRIPTED jobs (`processNextJob` via local_worker).
 *   2. Triggers `/api/cron/publish` periodically (honors DB `autoPublishOnline` & `maxUploadsPerDay`).
 *   3. Refreshes creator YouTube source feeds (`collect_channel_data`) every cycle.
 *   4. Syncs YouTube Analytics (`/api/cron/analytics`) into PostgreSQL.
 *   5. In explicit AUTONOMOUS mode (autoPilotEnabled + autonomyMode=AUTONOMOUS),
 *      asks `/api/pipeline/trigger` to generate new verified jobs when the queue is empty.
 *
 * Usage:
 *   node --import ./scripts/register_hook.mjs scripts/cloud_daemon.mjs
 *   node --import ./scripts/register_hook.mjs scripts/cloud_daemon.mjs --once
 */

import 'dotenv/config';
import { processNextJob } from './local_worker.mjs';

const rawEnvUrl = process.env.WORKER_API_URL || process.env.WEB_URL;
const vercelUrl = process.env.VERCEL_API_URL;
const baseUrl = (rawEnvUrl || (vercelUrl && !vercelUrl.includes('your-app') ? vercelUrl : 'http://127.0.0.1:3000')).replace(/\/+$/, '');
const secret = process.env.PIPELINE_SECRET?.trim();
const isOnce = process.argv.includes('--once');

const RENDER_POLL_MS = parseInt(process.env.DAEMON_RENDER_POLL_MS || '10000', 10);
const PUBLISH_INTERVAL_MS = parseInt(process.env.DAEMON_PUBLISH_INTERVAL_MS || '300000', 10); // 5 min
const CREATOR_SYNC_INTERVAL_MS = parseInt(process.env.DAEMON_CREATOR_SYNC_INTERVAL_MS || '3600000', 10); // 60 min
const ANALYTICS_INTERVAL_MS = parseInt(process.env.DAEMON_ANALYTICS_INTERVAL_MS || '21600000', 10); // 6 hours
const GENERATE_INTERVAL_MS = parseInt(process.env.DAEMON_GENERATE_INTERVAL_MS || '21600000', 10); // 6 hours

if (!secret) {
  console.error('[Cloud Daemon] ERROR: PIPELINE_SECRET is not set. Exiting fail-closed.');
  process.exit(1);
}

console.log('===============================================================');
console.log(' SIMPLYYTR 24/7 Cloud Daemon Starting');
console.log(` Target API: ${baseUrl}`);
console.log(` Mode: ${isOnce ? 'SINGLE PASS (--once)' : '24/7 CONTINUOUS SERVICE'}`);
console.log('===============================================================\n');

async function triggerScheduledPublish() {
  try {
    const res = await fetch(`${baseUrl}/api/cron/publish`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ force: false }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      if (data.status === 'completed' || (data.publishedCount && data.publishedCount > 0)) {
        console.log(`[Cloud Daemon][Publish] Published ${data.publishedCount} video(s).`);
      } else {
        console.log(`[Cloud Daemon][Publish] Status=${data.status} (${data.reason || 'ok'})`);
      }
    } else {
      console.warn(`[Cloud Daemon][Publish] HTTP ${res.status}:`, data.error || data);
    }
  } catch (err) {
    console.warn('[Cloud Daemon][Publish] Request failed:', err.message);
  }
}

async function triggerAnalyticsSync() {
  try {
    const res = await fetch(`${baseUrl}/api/cron/analytics`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${secret}` },
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      console.log(`[Cloud Daemon][Analytics] Synced ${data.syncedJobsCount ?? 0} job(s).`);
    }
  } catch (err) {
    console.warn('[Cloud Daemon][Analytics] Sync error:', err.message);
  }
}

async function triggerContentGeneration() {
  try {
    const settingsRes = await fetch(`${baseUrl}/api/settings`);
    if (!settingsRes.ok) return;
    const settingsJson = await settingsRes.json().catch(() => ({}));
    const settings = settingsJson?.settings;
    if (!settings?.autoPilotEnabled) {
      console.log('[Cloud Daemon][Generate] Skipped (autoPilotEnabled=false).');
      return;
    }
    if (settings.autonomyMode !== 'AUTONOMOUS') {
      console.log('[Cloud Daemon][Generate] Skipped (autonomyMode is not AUTONOMOUS; operator review required).');
      return;
    }

    // Only generate when there is no renderable work waiting in the queue.
    const jobsRes = await fetch(`${baseUrl}/api/pipeline/jobs`);
    if (jobsRes.ok) {
      const jobsJson = await jobsRes.json().catch(() => ({}));
      const counts = jobsJson?.statusCounts || {};
      const queued = (counts.SCRIPTED || 0) + (counts.RENDERING || 0) + (counts.READY || 0);
      if (queued > 0) {
        console.log(`[Cloud Daemon][Generate] Skipped (${queued} job(s) already queued/in-flight).`);
        return;
      }
    }

    const res = await fetch(`${baseUrl}/api/pipeline/trigger`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ count: 1 }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.status === 'success') {
      console.log(`[Cloud Daemon][Generate] ${data.message || 'Generation request accepted.'}`);
    } else {
      console.warn(`[Cloud Daemon][Generate] HTTP ${res.status}:`, data.error || data.message || data);
    }
  } catch (err) {
    console.warn('[Cloud Daemon][Generate] Request failed:', err.message);
  }
}

async function syncAllCreators() {
  try {
    const res = await fetch(`${baseUrl}/api/pipeline/podcast`);
    if (!res.ok) return;
    const json = await res.json();
    const channels = json?.data?.channelProfiles?.channels || [];
    for (const ch of channels) {
      if (!ch?.id) continue;
      await fetch(`${baseUrl}/api/pipeline/podcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'collect_channel_data', channelId: ch.id }),
      }).catch(() => {});
    }
    console.log(`[Cloud Daemon][Feeds] Refreshed ${channels.length} creator network feed(s).`);
  } catch (err) {
    console.warn('[Cloud Daemon][Feeds] Sync error:', err.message);
  }
}

async function waitForApiReady(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return true;
    } catch {
      // Wait for container boot
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  return false;
}

async function run() {
  if (!isOnce) {
    await waitForApiReady();
  }

  let lastPublishAt = 0;
  let lastSyncAt = 0;
  let lastAnalyticsAt = 0;
  let lastGenerateAt = 0;

  const tick = async () => {
    const now = Date.now();

    // 1. Render any SCRIPTED queue job
    try {
      await processNextJob();
    } catch (err) {
      console.error('[Cloud Daemon][Render] Cycle error:', err.message);
    }

    // 1b. Generate new verified jobs (fails safe: requires explicit AUTONOMOUS mode)
    if (now - lastGenerateAt >= GENERATE_INTERVAL_MS || isOnce) {
      lastGenerateAt = now;
      await triggerContentGeneration();
      // If generation produced a SCRIPTED job, render it immediately in this pass.
      try {
        await processNextJob();
      } catch (err) {
        console.error('[Cloud Daemon][Render] Post-generate cycle error:', err.message);
      }
    }

    // 2. Scheduled YouTube upload pass (fails safe unless autoPublishOnline=true)
    if (now - lastPublishAt >= PUBLISH_INTERVAL_MS || isOnce) {
      lastPublishAt = now;
      await triggerScheduledPublish();
    }

    // 3. Creator channel feed sync
    if (!isOnce && now - lastSyncAt >= CREATOR_SYNC_INTERVAL_MS) {
      lastSyncAt = now;
      await syncAllCreators();
    }

    // 4. Analytics telemetry sync
    if (now - lastAnalyticsAt >= ANALYTICS_INTERVAL_MS || isOnce) {
      lastAnalyticsAt = now;
      await triggerAnalyticsSync();
    }
  };

  await tick();
  if (isOnce) {
    console.log('[Cloud Daemon] Single pass complete.');
    setTimeout(() => process.exit(0), 250);
    return;
  }

  setInterval(tick, RENDER_POLL_MS);
}

run().catch((err) => {
  console.error('[Cloud Daemon] Fatal error:', err);
  process.exit(1);
});
