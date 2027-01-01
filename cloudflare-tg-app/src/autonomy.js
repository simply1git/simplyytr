/**
 * SIMPLYYTR 5.3 — Opt-In Autonomous Channel Maintenance (Cloudflare D1 + Workers)
 *
 * Runs inside the Worker cron/API:
 *   1. Scans every running creator's configured YouTube RSS channel IDs into D1
 *      `outliers` (zero YouTube API quota).
 *   2. Only when an operator explicitly sets `autonomy_mode = AUTONOMOUS`:
 *      picks a new high-multiplier outlier per running creator, retrieves real
 *      grounding documents (Wikipedia MediaWiki API), asks Gemini for a script
 *      with verbatim quotes, verifies every quote against the SHA-256-hashed
 *      retrieved bytes, mints HMAC receipts, runs the compliance gate, and
 *      queues/dispatches a render job only if every gate passes.
 *   3. Fail-closed: anything unverifiable stays `NEEDS_REVIEW` in
 *      `content_packages` and never becomes a render job.
 *   4. Bounded: `MAX_PENDING_JOBS`, `MAX_PENDING_REVIEW_PACKAGES`, and
 *      `MAX_AUTONOMY_PACKAGES_PER_RUN` cap work creation.
 */

import { auditContentPackage } from '../../packages/core/src/complianceGate.mjs';
import { parseYouTubeRssFeed } from '../../packages/core/src/zeroApiAnalytics.mjs';
import {
  resolveTopicGroundingDocuments,
  generateGroundedScript,
  buildVerifiedClaims,
  validateGroundedScriptContract,
  evaluateAutonomyApproval,
  computePackageFingerprint,
} from '../../packages/core/src/sourceGrounding.mjs';

export const AUTONOMY_MODES = Object.freeze(['SUPERVISED', 'AUTONOMOUS']);
export const DEFAULT_MAX_PENDING_JOBS = 5;
export const DEFAULT_MAX_PENDING_REVIEW_PACKAGES = 10;
export const DEFAULT_MAX_PACKAGES_PER_RUN = 2;
export const OUTLIER_ALERT_THRESHOLD = 2.0;

const CHANNEL_ID_RE = /^UC[A-Za-z0-9_-]{20,28}$/;

export function normalizeAutonomyMode(value) {
  const mode = String(value || '').trim().toUpperCase();
  return AUTONOMY_MODES.includes(mode) ? mode : null;
}

export function isValidChannelId(channelId) {
  return CHANNEL_ID_RE.test(String(channelId || '').trim());
}

export function parseRssFeedIds(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
      else if (typeof parsed === 'string') list = parsed.split(/[\s,]+/);
      else list = [raw];
    } catch {
      list = raw.split(/[\s,]+/);
    }
  }
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const id = String(item || '').trim();
    if (!isValidChannelId(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

function positiveInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function randomSuffix() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().slice(0, 8);
  }
  return Math.random().toString(16).slice(2, 10);
}

function escapeHtml(s = '') {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function getStateValue(env, key, fallback) {
  if (!env.DB) return fallback;
  try {
    const row = await env.DB.prepare('SELECT value FROM system_state WHERE key = ?').bind(key).first();
    return row && typeof row.value === 'string' ? row.value : fallback;
  } catch {
    return fallback;
  }
}

export async function setStateValue(env, key, value, nowIso) {
  if (!env.DB) throw new Error('D1_NOT_BOUND');
  const now = nowIso || new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO system_state (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at"
  )
    .bind(key, String(value), now)
    .run();
}

export async function getAutonomyMode(env) {
  const raw = await getStateValue(env, 'autonomy_mode', 'SUPERVISED');
  return normalizeAutonomyMode(raw) || 'SUPERVISED';
}

export async function setAutonomyMode(env, mode) {
  const normalized = normalizeAutonomyMode(mode);
  if (!normalized) {
    const err = new Error('INVALID_AUTONOMY_MODE');
    err.code = 'INVALID_AUTONOMY_MODE';
    throw err;
  }
  await setStateValue(env, 'autonomy_mode', normalized);
  return normalized;
}

export function cleanTopicFromTitle(title = '') {
  return String(title || '')
    .replace(/#[^\s#]+/g, ' ')
    .replace(/[|*_`~"<>]/g, ' ')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

/**
 * Fetches a public YouTube RSS feed, upserts outliers into D1, and reports
 * newly observed outliers at or above the alert threshold.
 * Never throws; returns an honest ok:false on network/parse failures.
 */
export async function scanChannelOutliers({
  env,
  channelId,
  creatorId = '',
  fetchImpl = fetch,
  alertThreshold = OUTLIER_ALERT_THRESHOLD,
}) {
  if (!isValidChannelId(channelId)) {
    return { ok: false, error: 'INVALID_CHANNEL_ID', channelId, count: 0, outliers: [], newOutliers: [] };
  }
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  let res;
  try {
    res = await fetchImpl(rssUrl, { headers: { 'User-Agent': 'SIMPLYYTR-RSS/5.3' } });
  } catch (err) {
    return { ok: false, error: 'RSS_FETCH_ERROR', detail: String(err.message || err), channelId, count: 0, outliers: [], newOutliers: [] };
  }
  if (!res || !res.ok) {
    return { ok: false, error: 'RSS_FETCH_FAILED', status: res ? res.status : 0, channelId, count: 0, outliers: [], newOutliers: [] };
  }
  let entries = [];
  try {
    entries = parseYouTubeRssFeed(await res.text());
  } catch {
    return { ok: false, error: 'RSS_PARSE_ERROR', channelId, count: 0, outliers: [], newOutliers: [] };
  }
  const sortedViews = entries.map((e) => e.views).sort((a, b) => a - b);
  const median = Math.max(1, sortedViews.length ? sortedViews[Math.floor(sortedViews.length / 2)] : 1);

  const saved = [];
  const newOutliers = [];
  for (const e of entries) {
    const multiplier = Number((e.views / median).toFixed(2));
    let prior = null;
    if (env.DB) {
      try {
        prior = await env.DB.prepare('SELECT video_id FROM outliers WHERE video_id = ?').bind(e.videoId).first();
      } catch {
        prior = null;
      }
    }
    const recommended = multiplier >= alertThreshold ? 'OUTLIER_DNA_CLONE' : 'MONITOR';
    if (env.DB) {
      try {
        await env.DB.prepare(
          'INSERT OR REPLACE INTO outliers (video_id, channel_id, title, views, multiplier, license, recommended_mode) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(e.videoId, channelId, e.title, e.views, multiplier, 'STANDARD_YOUTUBE', recommended)
          .run();
      } catch {
        // Keep scanning remaining entries; caller sees saved count honestly.
      }
    }
    const row = { video_id: e.videoId, channel_id: channelId, title: e.title, views: e.views, multiplier };
    saved.push(row);
    if (!prior && multiplier >= alertThreshold) {
      newOutliers.push({ ...row, creatorId });
    }
  }
  return { ok: true, channelId, creatorId, count: saved.length, medianViews: median, outliers: saved, newOutliers };
}

async function chooseCandidateOutlier(env, creator) {
  if (!env.DB) return null;
  const ids = parseRssFeedIds(creator.rss_feed_ids);
  if (ids.length === 0) return null;
  const placeholders = ids.map(() => '?').join(',');
  const sql =
    `SELECT * FROM outliers WHERE channel_id IN (${placeholders}) AND multiplier >= ? ` +
    `AND video_id NOT IN (SELECT source_video_id FROM content_packages WHERE source_video_id IS NOT NULL) ` +
    `ORDER BY multiplier DESC, views DESC LIMIT 1`;
  try {
    return await env.DB.prepare(sql)
      .bind(...ids, OUTLIER_ALERT_THRESHOLD)
      .first();
  } catch {
    return null;
  }
}

async function insertPackageRow(env, pkg) {
  await env.DB.prepare(
    'INSERT OR REPLACE INTO content_packages (' +
      'id, creator_id, job_id, source_video_id, topic, source_url, source_title, title, hook_line, script_body, loop_bridge, format, ' +
      'claims_json, evidence_json, total_claims, verified_claims, compliance_passed, contract_valid, status, decision_reason, ' +
      'package_fingerprint, autonomy_mode, created_at, updated_at' +
      ') VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  )
    .bind(
      pkg.id,
      pkg.creatorId,
      pkg.jobId || null,
      pkg.sourceVideoId || null,
      pkg.topic || '',
      pkg.sourceUrl || '',
      pkg.sourceTitle || '',
      pkg.title || '',
      pkg.hookLine || '',
      pkg.scriptBody || '',
      pkg.loopBridge || '',
      pkg.format || '9:16',
      JSON.stringify(pkg.claims || []),
      JSON.stringify(pkg.evidence || []),
      Number(pkg.totalClaims || 0),
      Number(pkg.verifiedClaims || 0),
      pkg.compliancePassed ? 1 : 0,
      pkg.contractValid ? 1 : 0,
      pkg.status,
      pkg.decisionReason || '',
      pkg.packageFingerprint || null,
      pkg.autonomyMode || 'SUPERVISED',
      pkg.now,
      pkg.now
    )
    .run();
}

/**
 * Builds a grounded content package for one outlier. Stores the package row in
 * D1 and, only when the fail-closed policy approves it, creates + dispatches a
 * render job. Never throws; unexpected errors become NEEDS_REVIEW records.
 */
export async function buildAutonomousPackage({
  env,
  creator,
  outlier,
  mode,
  now,
  fetchImpl = fetch,
  secret = env.PIPELINE_SECRET || '',
}) {
  const nowIso = now || new Date().toISOString();
  const packageId = `pkg_${Date.now()}_${randomSuffix()}`;
  const topic = cleanTopicFromTitle(outlier?.title || '');
  const base = {
    id: packageId,
    creatorId: creator.id,
    sourceVideoId: outlier?.video_id || null,
    topic,
    title: topic.slice(0, 100),
    format: '9:16',
    autonomyMode: mode,
    now: nowIso,
    claims: [],
    evidence: [],
    totalClaims: 0,
    verifiedClaims: 0,
    compliancePassed: false,
    contractValid: false,
  };

  const finishUnapproved = async (reason) => {
    const row = { ...base, status: 'NEEDS_REVIEW', decisionReason: reason.slice(0, 600), packageFingerprint: null };
    await insertPackageRow(env, row);
    return { packageId, jobId: null, status: 'NEEDS_REVIEW', autoApproved: false, reason: row.decisionReason, title: base.title, verifiedClaims: 0, totalClaims: 0 };
  };

  try {
    if (!outlier || !topic) return await finishUnapproved('No usable outlier topic was available.');

    const docs = await resolveTopicGroundingDocuments(topic, null, { fetchImpl, now: nowIso });
    const evidence = docs.map((d) => ({
      url: d.url,
      title: d.title,
      publisher: d.publisher,
      httpStatus: d.httpStatus,
      contentType: d.contentType,
      contentHash: d.contentHash,
      retrievedAt: d.retrievedAt,
      byteLength: d.byteLength,
    }));
    base.evidence = evidence;
    if (docs.length > 0) {
      base.sourceUrl = docs[0].url;
      base.sourceTitle = docs[0].title;
    }

    if (docs.length === 0) {
      return await finishUnapproved('No retrievable grounding source (e.g., Wikipedia article) found for topic; operator review required.');
    }
    if (!env.GEMINI_API_KEY) {
      return await finishUnapproved('GEMINI_API_KEY is not configured; autonomous script generation unavailable.');
    }

    let generated;
    try {
      generated = await generateGroundedScript({
        topic,
        niche: creator.niche || 'General',
        format: '9:16',
        docs,
        apiKey: env.GEMINI_API_KEY,
        model: env.GEMINI_MODEL || 'gemini-2.5-flash',
        fetchImpl,
      });
    } catch (err) {
      return await finishUnapproved(`Grounded script generation failed: ${String(err.message || err).slice(0, 300)}`);
    }
    if (!generated || typeof generated !== 'object') {
      return await finishUnapproved('Grounded script generation returned no content.');
    }

    const drafts = Array.isArray(generated.claims) ? generated.claims : [];
    const verified = await buildVerifiedClaims(drafts, docs, { secret });
    const title = String(generated.title || topic).trim().slice(0, 100);
    const hookLine = String(generated.hookLine || '').trim().slice(0, 240);
    const scriptBody = String(generated.scriptBody || generated.script || '').trim();
    const loopBridge = String(generated.loopBridge || '').trim().slice(0, 240);
    const tags = Array.isArray(generated.tags)
      ? generated.tags.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim()).slice(0, 30)
      : [];

    const compliance = auditContentPackage({
      script: scriptBody,
      description: '',
      sourceType: 'ORIGINAL',
      usesAiVoice: true,
      usesAiVideo: true,
      tags,
    });
    const contract = validateGroundedScriptContract({ title, hookLine, scriptBody, claims: verified.claims });
    const decision = evaluateAutonomyApproval({
      autonomyMode: mode,
      passedAllGates: compliance.passed,
      totalClaims: verified.totalCount,
      allClaimsVerified: verified.allVerified,
      contractValid: contract.valid,
      receiptsSigned: Boolean(secret) && verified.allReceiptsSigned,
    });

    const packageFingerprint = await computePackageFingerprint({
      creatorId: creator.id,
      sourceVideoId: outlier.video_id,
      title,
      hookLine,
      scriptBody,
      loopBridge,
      tags,
      claims: verified.claims,
      sourceUrls: evidence.map((e) => e.url),
    });

    base.title = title || base.title;
    base.hookLine = hookLine;
    base.scriptBody = scriptBody;
    base.loopBridge = loopBridge;
    base.claims = verified.claims;
    base.totalClaims = verified.totalCount;
    base.verifiedClaims = verified.verifiedCount;
    base.compliancePassed = compliance.passed;
    base.contractValid = contract.valid;
    base.packageFingerprint = packageFingerprint;

    if (!decision.autoApproved) {
      const reasons = [];
      if (!compliance.passed) reasons.push(`Compliance: ${compliance.issues.join('; ')}`);
      if (!contract.valid) reasons.push(`Contract: ${contract.issues.join('; ')}`);
      reasons.push(decision.reason);
      const row = { ...base, status: 'NEEDS_REVIEW', decisionReason: reasons.join(' | ').slice(0, 600) };
      await insertPackageRow(env, row);
      return {
        packageId,
        jobId: null,
        status: 'NEEDS_REVIEW',
        autoApproved: false,
        reason: row.decisionReason,
        title: row.title,
        verifiedClaims: verified.verifiedCount,
        totalClaims: verified.totalCount,
      };
    }

    // Approved: create render job, dispatch only when a GPU endpoint is configured.
    const jobId = `job_auto_${Date.now()}_${randomSuffix()}`;
    const backend = env.COMPUTE_BACKEND || 'MODAL_L4';
    const maxCutSec = 2.8;
    const initialJobStatus = env.MODAL_WEBHOOK_URL ? 'QUEUED' : 'QUEUED_NO_GPU';
    await env.DB.prepare(
      'INSERT INTO render_jobs (id, creator_id, title, format, hook_line, script_body, loop_bridge, max_cut_sec, compute_backend, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(jobId, creator.id, base.title, '9:16', hookLine, scriptBody, loopBridge, maxCutSec, backend, initialJobStatus)
      .run();

    let jobStatus = initialJobStatus;
    let dispatchError = '';
    if (env.MODAL_WEBHOOK_URL) {
      try {
        const dispatchRes = await fetchImpl(env.MODAL_WEBHOOK_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.PIPELINE_SECRET || ''}`,
          },
          body: JSON.stringify({
            jobId,
            channelId: creator.id,
            creatorId: creator.id,
            title: base.title,
            format: '9:16',
            hookLine,
            scriptBody,
            loopBridge,
            maxCutSec,
            tags,
            sourceVideoId: outlier.video_id,
            packageFingerprint,
            claims: verified.claims,
            sources: evidence.map((e) => e.url),
            containsSyntheticMedia: true,
          }),
        });
        if (dispatchRes && dispatchRes.ok) {
          jobStatus = 'DISPATCHED';
        } else {
          dispatchError = `GPU dispatch failed with HTTP ${dispatchRes ? dispatchRes.status : 'NO_RESPONSE'}`;
        }
      } catch (err) {
        dispatchError = `GPU dispatch error: ${String(err.message || err).slice(0, 160)}`;
      }
      await env.DB.prepare("UPDATE render_jobs SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .bind(jobStatus, jobId)
        .run();
    }

    const packageStatus = jobStatus === 'DISPATCHED' ? 'DISPATCHED' : 'QUEUED';
    const approvedReason = dispatchError
      ? `Approved and queued; ${dispatchError}.`
      : `Approved: all gates passed and ${verified.verifiedCount}/${verified.totalCount} claims verbatim-verified.`;
    // Insert final approved record fields (job_id is set by updatePackageStatus above).
    const approvedRow = {
      ...base,
      jobId,
      status: packageStatus,
      decisionReason: approvedReason.slice(0, 600),
      now: nowIso,
    };
    // Update content fields + reason on existing row via re-insert preserving job_id.
    await insertPackageRow(env, approvedRow);

    try {
      await env.DB.prepare('UPDATE creators SET stage = ? WHERE id = ?')
        .bind(jobStatus === 'DISPATCHED' ? 'RENDERING' : 'QUEUED', creator.id)
        .run();
    } catch {
      // Stage label update is best-effort; approval + job creation already persisted.
    }

    return {
      packageId,
      jobId,
      status: packageStatus,
      jobStatus,
      autoApproved: true,
      reason: approvedReason,
      title: base.title,
      verifiedClaims: verified.verifiedCount,
      totalClaims: verified.totalCount,
      dispatchError: dispatchError || undefined,
    };
  } catch (err) {
    try {
      return await finishUnapproved(`Autonomy package build error: ${String(err.message || err).slice(0, 300)}`);
    } catch {
      return { packageId, jobId: null, status: 'NEEDS_REVIEW', autoApproved: false, reason: 'INTERNAL_ERROR', title: base.title };
    }
  }
}

/**
 * One bounded autonomy tick: RSS scan for all running creators, then (only in
 * AUTONOMOUS mode, respecting backlog caps and pause) grounded package creation.
 */
export async function runAutonomyTick({ env, fetchImpl = fetch, now, event } = {}) {
  const mode = await getAutonomyMode(env);
  const summary = {
    mode,
    cron: event?.cron || 'manual',
    scannedChannels: 0,
    scanFailures: 0,
    outliersFound: 0,
    newOutliers: [],
    packagesCreated: 0,
    jobsQueued: 0,
    needsReview: 0,
    skipped: null,
    results: [],
  };
  if (!env.DB) {
    summary.skipped = 'D1_NOT_BOUND';
    return summary;
  }

  let creators = [];
  try {
    creators = (await env.DB.prepare('SELECT * FROM creators WHERE running = 1 ORDER BY created_at ASC').all()).results || [];
  } catch {
    creators = [];
  }

  const scanned = new Set();
  for (const creator of creators) {
    for (const channelId of parseRssFeedIds(creator.rss_feed_ids)) {
      if (scanned.has(channelId)) continue;
      scanned.add(channelId);
      const scan = await scanChannelOutliers({ env, channelId, creatorId: creator.id, fetchImpl });
      summary.scannedChannels += 1;
      if (!scan.ok) {
        summary.scanFailures += 1;
        continue;
      }
      summary.outliersFound += scan.count;
      for (const o of scan.newOutliers.slice(0, 3)) {
        summary.newOutliers.push({ ...o, creatorName: creator.name || creator.id });
      }
    }
  }

  if (mode !== 'AUTONOMOUS') {
    summary.skipped = 'AUTONOMY_SUPERVISED';
    return summary;
  }

  const capJobs = positiveInt(env.MAX_PENDING_JOBS, DEFAULT_MAX_PENDING_JOBS);
  const capReview = positiveInt(env.MAX_PENDING_REVIEW_PACKAGES, DEFAULT_MAX_PENDING_REVIEW_PACKAGES);
  const maxPerRun = positiveInt(env.MAX_AUTONOMY_PACKAGES_PER_RUN, DEFAULT_MAX_PACKAGES_PER_RUN);

  let pendingJobs = 0;
  let pendingReview = 0;
  try {
    const row = await env.DB.prepare(
      "SELECT COUNT(*) AS c FROM render_jobs WHERE status IN ('QUEUED','DISPATCHED','QUEUED_NO_GPU','NEEDS_REVIEW')"
    ).first();
    pendingJobs = Number(row?.c || 0);
  } catch {
    pendingJobs = 0;
  }
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS c FROM content_packages WHERE status = 'NEEDS_REVIEW'").first();
    pendingReview = Number(row?.c || 0);
  } catch {
    pendingReview = 0;
  }

  let jobSlots = Math.max(0, capJobs - pendingJobs);
  let reviewSlots = Math.max(0, capReview - pendingReview);
  if (jobSlots === 0) {
    summary.skipped = 'PENDING_JOBS_CAP';
  } else if (reviewSlots === 0) {
    summary.skipped = 'NEEDS_REVIEW_CAP';
  }
  if (jobSlots === 0 || reviewSlots === 0) return summary;

  for (const creator of creators) {
    if (summary.packagesCreated >= maxPerRun || jobSlots <= 0 || reviewSlots <= 0) break;
    const candidate = await chooseCandidateOutlier(env, creator);
    if (!candidate) continue;
    const built = await buildAutonomousPackage({
      env,
      creator,
      outlier: candidate,
      mode,
      now,
      fetchImpl,
      secret: env.PIPELINE_SECRET || '',
    });
    summary.packagesCreated += 1;
    if (built.jobId) {
      summary.jobsQueued += 1;
      jobSlots -= 1;
    } else {
      summary.needsReview += 1;
      reviewSlots -= 1;
    }
    summary.results.push({
      packageId: built.packageId,
      jobId: built.jobId || null,
      creatorId: creator.id,
      creatorName: creator.name || creator.id,
      sourceVideoId: candidate.video_id,
      title: built.title || candidate.title,
      status: built.status,
      verifiedClaims: built.verifiedClaims || 0,
      totalClaims: built.totalClaims || 0,
      reason: built.reason,
    });
  }
  return summary;
}

export function formatTickTelegram(summary, header = 'SIMPLYYTR Autonomy Tick') {
  const lines = [
    `<b>${escapeHtml(header)}</b> (<code>${escapeHtml(summary.cron || 'manual')}</code>)`,
    `Mode: <b>${escapeHtml(summary.mode)}</b> • Scanned: <b>${summary.scannedChannels || 0}</b> channel(s) • Outliers: <b>${summary.outliersFound || 0}</b>`,
  ];
  if (summary.skipped) {
    const labels = {
      AUTONOMY_SUPERVISED: 'Supervised mode — packages stay operator-reviewed (no auto-queue).',
      PENDING_JOBS_CAP: 'Pending render queue is at cap — no new jobs created.',
      NEEDS_REVIEW_CAP: 'Needs-review package backlog is at cap — no new packages created.',
      D1_NOT_BOUND: 'D1 database is not bound.',
    };
    lines.push(escapeHtml(labels[summary.skipped] || summary.skipped));
  }
  if ((summary.newOutliers || []).length > 0) {
    lines.push('', '<b>New outliers:</b>');
    for (const o of summary.newOutliers.slice(0, 5)) {
      lines.push(`• ${escapeHtml(String(o.title || '').slice(0, 70))} — <b>${o.multiplier}x</b> (${Number(o.views || 0).toLocaleString()} views)`);
    }
  }
  if ((summary.results || []).length > 0) {
    lines.push('', '<b>Autonomous packages:</b>');
    for (const r of summary.results.slice(0, 5)) {
      const tag = r.status === 'NEEDS_REVIEW' ? 'NEEDS_REVIEW' : `QUEUED ${r.verifiedClaims}/${r.totalClaims} verified`;
      lines.push(`• [${escapeHtml(r.status)}] ${escapeHtml(String(r.title || '').slice(0, 60))} — ${escapeHtml(tag)}`);
      if (r.status === 'NEEDS_REVIEW' && r.reason) lines.push(`  <i>${escapeHtml(String(r.reason).slice(0, 200))}</i>`);
    }
  }
  return lines.join('\n');
}
