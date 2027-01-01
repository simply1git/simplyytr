import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const PYTHON_BIN = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'python' : 'python3');

import {
  encryptSecret,
  decryptSecret,
  hashPassword,
  verifyPassword,
  createSignedSessionToken,
  verifySignedSessionToken,
  verifyAuth,
  claimNextRenderJobPg,
  scanAndSanitizeScript,
  auditContentPackage,
  AutonomousChannelRegistry,
  buildHubAndSpokePlan,
  detectOutlierTopics,
  generateThreePassLongFormScript,
  buildCopyToYouTubeExportPack,
  generatePackagingSuite,
  scoreThumbnailLegibility,
  generateAllThumbnailPngs,
  calculateClipNetPayout,
  rankClippingCampaigns,
  validateClipAgainstBrief,
  summarizeClippingLedger,
  buildPublicMediaUrl,
  QuotaLedger,
  buildVideoInsertMetadata,
  uploadVideoResumable,
  fetchVideoAnalyticsReport,
  createDefaultBanditArms,
  selectThompsonStrategy,
  updateBanditArm,
  evaluateMonetizationStatus,
  verifyTelegramMiniAppInitData,
  AsyncJobQueue,
} from '../packages/core/src/index.mjs';

test('1. AES-256-GCM token encryption & scrypt password hashing', () => {
  const key = crypto.randomBytes(32).toString('hex');
  const cipher = encryptSecret('ya29.refresh_secret_token', key);
  assert.ok(cipher.startsWith('v1:'));
  assert.equal(decryptSecret(cipher, key), 'ya29.refresh_secret_token');

  const pwHash = hashPassword('SuperStrongOperatorPass!2026');
  assert.equal(verifyPassword('SuperStrongOperatorPass!2026', pwHash), true);
  assert.equal(verifyPassword('WrongPass', pwHash), false);
});

test('2. Real signed dashboard session auth + fail-closed worker auth + CSRF', () => {
  const sessionSecret = 'session-secret-test-key-32-chars!!';
  const pipelineSecret = 'pipeline-secret-test-key-32-chars!';
  const token = createSignedSessionToken({ userId: 'u1', email: 'op@test.com', role: 'ADMIN' }, sessionSecret);
  assert.equal(verifySignedSessionToken(token, sessionSecret).valid, true);

  const anonReq = new Request('https://studio.test/api/pipeline/pillar', { method: 'POST' });
  assert.equal(verifyAuth(anonReq, { pipelineSecret, sessionSecret }).authenticated, false);

  const dashReq = new Request('https://studio.test/api/pipeline/pillar', {
    method: 'POST',
    headers: {
      cookie: `simplyytr_session=${token}`,
      host: 'studio.test',
      origin: 'https://studio.test',
      'sec-fetch-site': 'same-origin',
    },
  });
  assert.equal(verifyAuth(dashReq, { pipelineSecret, sessionSecret }).authenticated, true);

  const csrfReq = new Request('https://studio.test/api/pipeline/pillar', {
    method: 'POST',
    headers: {
      cookie: `simplyytr_session=${token}`,
      host: 'studio.test',
      origin: 'https://evil.example',
      'sec-fetch-site': 'cross-site',
    },
  });
  assert.equal(verifyAuth(csrfReq, { pipelineSecret, sessionSecret }).authenticated, false);
});

test('3. Compliance gate fixes v2 $1 bug, blocks reused/evasion content, flags synthetic media', () => {
  const sanitized = scanAndSanitizeScript('This strategy destroyed the old benchmark and killed it.');
  assert.equal(sanitized.cleanText.includes('$1'), false);
  assert.ok(sanitized.cleanText.includes('transformed'));

  const badAudit = auditContentPackage({
    script: 'Copied straight from a podcast without any original commentary or value added whatsoever.',
    sourceType: 'THIRD_PARTY_CLIP',
    hasOriginalCommentary: false,
    renderFlags: { colorScramble: true },
    usesAiVoice: true,
  });
  assert.equal(badAudit.passed, false);
  assert.equal(badAudit.containsSyntheticMedia, true);
});

test('4. Autonomous Internal Channel Registry + Copy-to-YouTube Export Pack', () => {
  const reg = new AutonomousChannelRegistry();
  const ch = reg.spawnAutonomousChannel({ nicheKey: 'hardware-robotics', customName: 'RoboForge Lab' });
  assert.equal(ch.mode, 'AUTONOMOUS_INTERNAL');
  assert.equal(ch.handle, '@roboforgelab');

  const plan = buildHubAndSpokePlan({
    channelId: ch.id,
    topic: 'Autonomous Quadruped Gait Control in 2026',
    niche: ch.niche,
    targetDurationMinutes: 14,
    shortCount: 4,
  });
  const packSuite = generatePackagingSuite({ topic: plan.longFormPillar.topic, title: plan.longFormPillar.title });
  const exportPack = buildCopyToYouTubeExportPack({
    channel: ch,
    pillar: plan.longFormPillar,
    shortClips: plan.shortFunnelClips,
    thumbnails: packSuite.thumbnails,
  });

  assert.equal(exportPack.channelSetupCopy.channelName, 'RoboForge Lab');
  assert.equal(exportPack.longFormUploadPack.thumbnailTestAndCompareVariants.length, 3);
  assert.equal(exportPack.shortFunnelUploadPacks.length, 4);
});

test('5. Gemini 2.5 Outlier Scout & 3-Pass Retention Scriptwriter', async () => {
  const ranked = detectOutlierTopics([
    { title: 'Normal Video', views: 2000, channelMedianViews: 2000, ageHours: 48 },
    { title: 'Breakout AI Agent System', views: 45000, channelMedianViews: 3000, ageHours: 12 },
  ]);
  assert.equal(ranked[0].isBreakout, true);
  assert.equal(ranked[0].outlierMultiplier, 15);

  const draft = await generateThreePassLongFormScript({
    topic: 'Breakout AI Agent System',
    niche: 'ai-engineering',
    targetMinutes: 12,
    apiKey: '',
  });
  assert.equal(draft.retentionChecklist.midRollEligible, true);
});

test('6. 3-Variant Thumbnail Packaging Lab + Real 1280x720 PNG Generation', async () => {
  assert.equal(scoreThumbnailLegibility('94% FAIL').passed, true);
  assert.equal(scoreThumbnailLegibility('Too many words for a tiny mobile screen thumbnail').passed, false);

  const suite = generatePackagingSuite({ topic: 'Edge Robotics', title: 'Why 94% of Edge Robots Fail in Production' });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_thumbs_'));
  try {
    const rendered = await generateAllThumbnailPngs({
      thumbnails: suite.thumbnails,
      outDir: tmpDir,
      palette: { bg: '#0B0F19', accent: '#38BDF8' },
      apiKey: '', // Exercises deterministic high-contrast 1280x720 PNG studio card
    });
    assert.equal(rendered.length, 3);
    for (const r of rendered) {
      assert.ok(fs.existsSync(r.filePath));
      assert.ok(fs.statSync(r.filePath).size > 2000);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('7. Clipping & Earning Bounty Engine (Content Rewards / Whop / Vyro / X)', () => {
  const ranked = rankClippingCampaigns([
    { id: 'c1', cpmUsd: 1.0, platformFeePct: 10, maxPayoutPerClipUsd: 100, remainingBudgetUsd: 500, allowedPlatforms: ['TIKTOK'] },
    { id: 'c2', cpmUsd: 2.0, platformFeePct: 10, maxPayoutPerClipUsd: 200, remainingBudgetUsd: 4000, allowedPlatforms: ['YOUTUBE_SHORTS'] },
  ]);
  assert.equal(ranked[0].id, 'c2');
  assert.equal(ranked[0].netCpmUsd, 1.8);

  const payout = calculateClipNetPayout({
    verifiedViews: 100000,
    cpmUsd: 1.5,
    platformFeePct: 10,
    minViewsThreshold: 2000,
    maxPayoutPerClipUsd: 200,
    remainingBudgetUsd: 4000,
  });
  assert.equal(payout.netTakeHomeUsd, 135);

  const briefCheck = validateClipAgainstBrief({
    campaign: { minDurationSec: 15, maxDurationSec: 60, allowedPlatforms: ['YOUTUBE_SHORTS'], requiredHashtags: ['#techpod'], requiredMention: '@founder' },
    clip: { startSec: 120, endSec: 162, platform: 'YOUTUBE_SHORTS', captionText: 'Insight from @founder #techpod #shorts' },
  });
  assert.equal(briefCheck.passed, true);

  const ledger = summarizeClippingLedger([
    { verifiedViews: 100000, estimatedNetUsd: 135, payoutStatus: 'PAID' },
    { verifiedViews: 50000, estimatedNetUsd: 0, payoutStatus: 'REJECTED' },
  ]);
  assert.equal(ledger.realizedEffectiveCpmUsd, 0.9);
});

test('8. Streaming Resumable Uploader + 100/day QuotaLedger + R2 URL Builder', async () => {
  const tmpFile = path.join(os.tmpdir(), `simplyytr_test_${Date.now()}.mp4`);
  fs.writeFileSync(tmpFile, Buffer.alloc(1024 * 64, 0x41));
  const ledger = new QuotaLedger(2);
  const metadata = buildVideoInsertMetadata({
    title: 'Original Deep Dive',
    description: 'Chapters included',
    containsSyntheticMedia: true,
    scheduledPublishAt: '2026-12-10T12:00:00Z',
  });
  const mockFetch = async (_url, init) =>
    init.method === 'POST'
      ? new Response('', { status: 200, headers: { location: 'https://upload.mock/session/1' } })
      : new Response(JSON.stringify({ id: 'yt_vid_123' }), { status: 200 });

  try {
    const uploaded = await uploadVideoResumable({ filePath: tmpFile, accessToken: 'tok', metadata, quotaLedger: ledger, fetchImpl: mockFetch });
    assert.equal(uploaded.youtubeVideoId, 'yt_vid_123');
    assert.equal(ledger.getRemainingUploads(), 1);
  } finally {
    fs.unlinkSync(tmpFile);
  }
  assert.equal(buildPublicMediaUrl('clips/a.mp4', {}), '/api/media/clips%2Fa.mp4');
});

test('9. Real YouTube Analytics v2 + Thompson Sampling Bandit + YPP Tracker', async () => {
  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        columnHeaders: [
          { name: 'video' }, { name: 'views' }, { name: 'engagedViews' },
          { name: 'estimatedMinutesWatched' }, { name: 'averageViewDuration' },
          { name: 'averageViewPercentage' }, { name: 'subscribersGained' },
        ],
        rows: [['vid_abc', 15000, 14200, 92000, 368, 54.2, 210]],
      }),
      { status: 200 }
    );
  const report = await fetchVideoAnalyticsReport({ accessToken: 'tok', fetchImpl: mockFetch });
  let arms = createDefaultBanditArms('ch_1');
  arms[0] = updateBanditArm(arms[0], { ...report[0], format: 'LONG_FORM' });
  assert.ok(selectThompsonStrategy(arms).selectedStrategy);

  const ypp = evaluateMonetizationStatus({ subscribers: 1250, watchHours365d: 4320, monthlyLongFormViews: 80000, estimatedRpmUsd: 14.0 });
  assert.equal(ypp.yppEligible, true);
  assert.equal(ypp.revenueForecast.projectedAdSenseMonthlyUsd, 1120);
});

test('10. Telegram Mini App initData HMAC-SHA256 verification', () => {
  const botToken = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const authDate = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'AAHdF6IQ',
    user: JSON.stringify({ id: 987654321, first_name: 'Samartha' }),
  });
  const checkStr = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secretKey).update(checkStr).digest('hex'));
  assert.equal(verifyTelegramMiniAppInitData(params.toString(), botToken).valid, true);
  assert.equal(verifyTelegramMiniAppInitData(params.toString().replace('Samartha', 'Evil'), botToken).valid, false);
});

test('11. PostgreSQL Atomic FOR UPDATE SKIP LOCKED Job Claim', async () => {
  let sawSkipLocked = false;
  const mockPrisma = {
    $transaction: async (fn) =>
      fn({
        $queryRawUnsafe: async (sql) => {
          sawSkipLocked = sql.includes('FOR UPDATE SKIP LOCKED');
          return [{ id: 'job_pg_1' }];
        },
        renderJob: {
          update: async ({ where, data }) => ({ id: where.id, ...data }),
        },
      }),
  };
  const claimed = await claimNextRenderJobPg(mockPrisma, 'worker-42');
  assert.equal(sawSkipLocked, true);
  assert.equal(claimed.id, 'job_pg_1');
  assert.equal(claimed.status, 'LOCKED');
});

test('12. TTS Narration + 30fps Word Aligner -> remotion_props.json + Licensed B-Roll Fetcher', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_align_'));
  const alignScript = path.resolve(process.cwd(), 'apps/worker/src/media/audio_aligner.py');
  const brollScript = path.resolve(process.cwd(), 'apps/worker/src/media/broll_fetcher.py');
  try {
    const out = JSON.parse(
      execFileSync(PYTHON_BIN, [
        alignScript,
        '--script',
        'Most engineers miss step three when scaling autonomous video systems.',
        '--job-id',
        'align1',
        '--out-dir',
        tmpDir,
        '--offline',
      ]).toString('utf8')
    );
    assert.equal(out.status, 'aligned');
    assert.equal(out.wordCount, 10);
    const props = JSON.parse(fs.readFileSync(out.propsPath, 'utf8'));
    assert.equal(props.words.length, 10);
    assert.ok(fs.existsSync(props.audioPath));

    const broll = JSON.parse(
      execFileSync(PYTHON_BIN, [brollScript, '--query', 'robotics lab', '--orientation', 'landscape']).toString('utf8')
    );
    assert.equal(broll.status, 'ok');
    assert.ok(broll.clips[0].license.includes('ROYALTY_FREE'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('13. Async Job Queue + Real FFmpeg 16:9 -> 9:16 Clipping Bounty Vertical Cut', () => {
  const q = new AsyncJobQueue();
  const job = q.enqueue({ channelId: 'ch_1', jobType: 'RENDER_CLIP_BOUNTY', targetId: 'sub_1' });
  assert.equal(q.claimNext('w1').id, job.id);
  q.complete(job.id, { ok: true });

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_clip_'));
  const scriptPath = path.resolve(process.cwd(), 'apps/worker/src/media/render_engine.py');
  try {
    const srcOut = JSON.parse(
      execFileSync(PYTHON_BIN, [scriptPath, '--mode', 'long_form', '--job-id', 'src1', '--title', 'Source', '--out-dir', tmpDir, '--duration', '4']).toString('utf8')
    );
    const clipOut = JSON.parse(
      execFileSync(PYTHON_BIN, [scriptPath, '--mode', 'clip_bounty', '--job-id', 'bounty1', '--source-video', srcOut.outputPath, '--start-sec', '1', '--end-sec', '3', '--out-dir', tmpDir]).toString('utf8')
    );
    assert.equal(clipOut.status, 'rendered');
    assert.ok(fs.statSync(clipOut.outputPath).size > 1000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('14. Top 1% Viral Retention Director + Veo 3 Hero Shot Client + Micro-SFX Synthesis', async () => {
  const { buildTop1ViralStoryboard } = await import('../packages/core/src/top1ViralDirector.mjs');
  const sb = buildTop1ViralStoryboard({
    topic: 'The Hidden Gold Vault Under Manhattan',
    hookLine: '80 feet beneath Manhattan sits the most guarded room on Earth.',
    loopBridgeLine: 'And that is why...',
    aspectRatio: '9:16',
    maxShotSec: 3.2,
  });
  assert.ok(sb.avgShotSec <= 3.2);
  assert.ok(sb.heroMotionShots >= 2);
  assert.equal(sb.hasSeamlessLoop, true);
  assert.equal(sb.retentionScore, 100);
  assert.ok(sb.shots.some((s) => s.visualEngine === 'VEO_3_MOTION_VIDEO'));

  const veoScript = path.resolve(process.cwd(), 'apps/worker/src/media/veo_video_generator.py');
  const veoOut = JSON.parse(
    execFileSync(PYTHON_BIN, [veoScript, '--prompt', '90-ton steel vault door opening', '--aspect-ratio', '9:16', '--out', '/tmp/v.mp4', '--dry-run']).toString('utf8')
  );
  assert.equal(veoOut.status, 'dry_run');

  const tmpSfx = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_sfx_'));
  const sfxScript = path.resolve(process.cwd(), 'apps/worker/src/media/sfx_and_loop_master.py');
  try {
    const sfxOut = JSON.parse(execFileSync(PYTHON_BIN, [sfxScript, '--out-dir', tmpSfx]).toString('utf8'));
    assert.equal(sfxOut.status, 'ok');
    assert.ok(fs.existsSync(sfxOut.stems.BASS_DROP));
    assert.ok(fs.existsSync(sfxOut.stems.WHOOSH));
  } finally {
    fs.rmSync(tmpSfx, { recursive: true, force: true });
  }
});

test('15. Outlier Discovery, Viral DNA Clone, Anti-Strike Transformative Gate & FFmpeg Remix Cut', async () => {
  const {
    CHANNEL_SOURCE_MODES,
    scoreOutlierCandidates,
    extractViralDnaBlueprint,
    validateTransformativeRemix,
    buildTransformativeRemixPlan,
  } = await import('../packages/core/src/outlierRemixEngine.mjs');

  const ranked = scoreOutlierCandidates([
    { videoId: 'vid_low', title: 'Normal video', views: 12000, channelAvgViews: 10000, ageHours: 48 },
    {
      videoId: 'vid_cc',
      title: 'Why 99% of Submarines Never Reach This Depth',
      channelTitle: 'Deep Ocean Archive',
      views: 650000,
      channelAvgViews: 40000,
      ageHours: 36,
      license: 'CREATIVE_COMMONS',
    },
    {
      videoId: 'vid_std',
      title: '7 Seconds Inside a Nuclear Core',
      channelTitle: 'Tech Explained',
      views: 920000,
      channelAvgViews: 80000,
      ageHours: 24,
      license: 'STANDARD_YOUTUBE',
    },
  ]);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].videoId, 'vid_cc');
  assert.equal(ranked[0].recommendedMode, CHANNEL_SOURCE_MODES.CC_BY_CURATED);
  assert.equal(ranked[1].recommendedMode, CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE);

  // Viral DNA Clone (0% reused footage, 100% copyright-safe)
  const dna = extractViralDnaBlueprint(ranked[1], [
    { startSec: 0, endSec: 2.5, text: 'This blue glow means radiation is moving faster than light in water.' },
    { startSec: 2.5, endSec: 5.5, text: 'Engineers call it Cherenkov radiation.' },
  ]);
  assert.equal(dna.reusedSourceFootageSec, 0);
  assert.equal(dna.channelMode, CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE);

  // Raw re-upload must be hard-rejected
  const badPlan = validateTransformativeRemix({
    channelMode: CHANNEL_SOURCE_MODES.TRANSFORMATIVE_COMMENTARY,
    rawReupload: true,
    sourceCuts: [{ startSec: 0, endSec: 30 }],
    originalNarrationRatio: 0.1,
    sourceAudioDuckedOrStripped: false,
    visualTransform: 'NONE',
  });
  assert.equal(badPlan.approved, false);
  assert.equal(badPlan.riskLevel, 'HIGH_REJECT');
  assert.ok(badPlan.errors.some((e) => e.includes('REJECT_RAW_REUPLOAD')));

  // Compliant CC-BY Curated plan passes with auto-generated attribution
  const ccPlan = buildTransformativeRemixPlan({
    channelMode: CHANNEL_SOURCE_MODES.CC_BY_CURATED,
    outlierVideo: ranked[0],
    sourceCuts: [{ startSec: 0, endSec: 4, commentaryOverlay: 'Hull pressure breakdown' }],
    originalNarrationRatio: 0.72,
  });
  assert.equal(ccPlan.compliance.approved, true);
  assert.ok(ccPlan.attributionText.includes('CC BY 4.0'));

  // Compliant Transformative Commentary plan passes (<= 7s clips, >= 65% narration, stripped audio)
  const commentaryPlan = buildTransformativeRemixPlan({
    channelMode: CHANNEL_SOURCE_MODES.TRANSFORMATIVE_COMMENTARY,
    outlierVideo: ranked[1],
    sourceCuts: [{ startSec: 1, endSec: 6, commentaryOverlay: 'Physics breakdown' }],
    originalNarrationRatio: 0.78,
    visualTransform: 'DYNAMIC_ZOOM_CALLOUT',
  });
  assert.equal(commentaryPlan.compliance.approved, true);

  // Real Python Outlier Ingestor (discover dry-run + real FFmpeg transformative_cut)
  const ingestScript = path.resolve(process.cwd(), 'apps/worker/src/media/outlier_ingestor.py');
  const disc = JSON.parse(
    execFileSync(PYTHON_BIN, [ingestScript, '--mode', 'discover', '--query', 'deep ocean', '--license', 'creativeCommon', '--dry-run']).toString('utf8')
  );
  assert.equal(disc.status, 'dry_run');
  assert.equal(disc.items[0].license, 'CREATIVE_COMMONS');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simplyytr_remix_'));
  const renderScript = path.resolve(process.cwd(), 'apps/worker/src/media/render_engine.py');
  try {
    const srcOut = JSON.parse(
      execFileSync(PYTHON_BIN, [renderScript, '--mode', 'long_form', '--job-id', 'remix_src', '--title', 'Source', '--out-dir', tmpDir, '--duration', '5']).toString('utf8')
    );
    const cutPath = path.join(tmpDir, 'transformed_cut.mp4');
    const cutOut = JSON.parse(
      execFileSync(PYTHON_BIN, [
        ingestScript,
        '--mode',
        'transformative_cut',
        '--source-video',
        srcOut.outputPath,
        '--start-sec',
        '0.5',
        '--end-sec',
        '4.0',
        '--out',
        cutPath,
        '--aspect',
        '9:16',
      ]).toString('utf8')
    );
    assert.equal(cutOut.status, 'cut_transformed');
    assert.equal(cutOut.sourceAudioMode, 'STRIPPED');
    assert.ok(fs.statSync(cutPath).size > 1000);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('16. Zero-YouTube-API RSS & Studio CSV Bandit + Telegram Serverless + Modal/Kaggle Workers', async () => {
  const { parseYouTubeRssFeed, parseYouTubeStudioCsv } = await import('../packages/core/src/zeroApiAnalytics.mjs');
  const { buildChannelTopicSettings, buildRenderDispatchPayload } = await import('../tgcloud/bot.js');

  const sampleXml = `<feed><entry><yt:videoId>abc123XYZ</yt:videoId><yt:channelId>UC_TEST</yt:channelId><title>Inside the 90-Ton Vault</title><published>2026-12-09T10:00:00Z</published><media:group><media:community><media:statistics views="482000"/></media:community></media:group></entry></feed>`;
  const feed = parseYouTubeRssFeed(sampleXml);
  assert.equal(feed.length, 1);
  assert.equal(feed[0].videoId, 'abc123XYZ');
  assert.equal(feed[0].views, 482000);

  const sampleCsv = [
    'Video title,Views,Impressions click-through rate (%),Average percentage viewed (%),Hook strategy',
    'Total,540000,7.8,74.2,',
    'Hidden Gold Vault Under Manhattan,410000,9.4,86.5,CONTRAST_HOOK',
    'Mariana Trench 1ms Implosion,130000,6.2,61.9,CURIOSITY_GAP',
  ].join('\n');
  const parsedCsv = parseYouTubeStudioCsv(sampleCsv);
  assert.equal(parsedCsv.rows.length, 2);
  assert.equal(parsedCsv.rows[0].verdict, 'SCALE_WINNER');
  assert.ok(parsedCsv.rows[0].banditReward > 0.75);

  const tgSettings = buildChannelTopicSettings();
  assert.equal(tgSettings.payload.has_topic_sidebar, true);

  const dispatch = buildRenderDispatchPayload({
    jobId: 'job_v5_1',
    channelId: 'ch_vault',
    channelMode: 'OUTLIER_DNA_CLONE',
    topicThreadId: 104,
    computeBackend: 'MODAL_L4',
    scriptSpec: { topic: 'Gold Vault' },
  });
  assert.equal(dispatch.voiceEngine, 'KOKORO_82M');
  assert.equal(dispatch.videoEngine, 'LTX_2_5_PLUS_VEO_HOOK');

  const modalScript = path.resolve(process.cwd(), 'apps/worker/src/serverless/modal_worker.py');
  const modalOut = JSON.parse(execFileSync(PYTHON_BIN, [modalScript]).toString('utf8'));
  assert.equal(modalOut.voiceEngine, 'KOKORO_82M');

  const kaggleNb = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'apps/worker/src/serverless/kaggle_render_worker.ipynb'), 'utf8')
  );
  assert.ok(Array.isArray(kaggleNb.cells) && kaggleNb.cells.length >= 3);
});

test('17. Cloudflare Worker Telegram Bot + Web Crypto Mini App HMAC + CSV API + Render Webhook', async () => {
  const workerMod = await import('../cloudflare-tg-app/src/worker.js');
  const worker = workerMod.default;

  // Health endpoint
  const healthRes = await worker.fetch(new Request('https://worker.test/health'), { COMPUTE_BACKEND: 'MODAL_L4' });
  assert.equal(healthRes.status, 200);
  assert.equal((await healthRes.json()).status, 'ok');

  // Fail-closed Telegram webhook secret check
  const badHook = await worker.fetch(
    new Request('https://worker.test/telegram/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'wrong' },
      body: JSON.stringify({ message: { text: '/start', chat: { id: 1 } } }),
    }),
    { TELEGRAM_WEBHOOK_SECRET: 'real_secret' }
  );
  assert.equal(badHook.status, 401);

  // Native Web Crypto Mini App initData HMAC-SHA256 verification
  const botToken = '123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11';
  const params = new URLSearchParams({ auth_date: String(Math.floor(Date.now() / 1000)), user: '{"id":42}' });
  const checkStr = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', crypto.createHmac('sha256', secretKey).update(checkStr).digest('hex'));
  const verified = await workerMod.verifyTelegramInitDataWebCrypto(params.toString(), botToken);
  assert.equal(verified.valid, true);

  // Zero-API Studio CSV API endpoint
  const csvRes = await worker.fetch(
    new Request('https://worker.test/api/analytics/csv', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvText: 'Video title,Views,CTR,APV\nVault Short,410000,9.4,86.5' }),
    }),
    {}
  );
  const csvJson = await csvRes.json();
  assert.equal(csvJson.ok, true);
  assert.equal(csvJson.rows[0].verdict, 'SCALE_WINNER');

  // R2 path-traversal guard + HTTP Range streaming (206 Partial Content)
  const badKey = await worker.fetch(new Request('https://worker.test/media/..%2Fsecret.txt'), { MEDIA_BUCKET: {} });
  assert.equal(badKey.status, 400);

  const rangeRes = await worker.fetch(
    new Request('https://worker.test/media/episodes/demo/shorts/clip.mp4', {
      headers: { Range: 'bytes=0-3' },
    }),
    {
      MEDIA_BUCKET: {
        get: async () => ({
          body: new Uint8Array([1, 2, 3, 4]),
          size: 100,
          range: { offset: 0, length: 4 },
          httpEtag: '"etag1"',
          httpMetadata: { contentType: 'video/mp4' },
        }),
      },
    }
  );
  assert.equal(rangeRes.status, 206);
  assert.equal(rangeRes.headers.get('Content-Range'), 'bytes 0-3/100');
  assert.equal(rangeRes.headers.get('Accept-Ranges'), 'bytes');

  // Invalid channel ID rejected by zero-API RSS outlier scanner
  const badScan = await worker.fetch(
    new Request('https://worker.test/api/outliers/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelId: 'not_a_uc_id' }),
    }),
    {}
  );
  assert.equal(badScan.status, 400);

  // Global Platform Pause/Resume blocks job dispatch with HTTP 409 + Video delete removes R2 & D1
  const mockState = { paused: '0', videos: { vid_1: { id: 'vid_1', r2_video_key: 'episodes/e/shorts/v.mp4', r2_thumb_key: 'episodes/e/shorts/v_thumb.jpg', size_bytes: 1234 } }, jobs: {} };
  const deletedR2 = [];
  const mockEnv = {
    MEDIA_BUCKET: { delete: async (k) => { deletedR2.push(k); } },
    DB: {
      prepare: (sql) => ({
        bind: (...args) => ({
          first: async () => {
            if (sql.includes('FROM videos WHERE id')) return mockState.videos[args[0]] || null;
            return null;
          },
          run: async () => {
            if (sql.includes('INSERT INTO system_state')) mockState.paused = args[0];
            if (sql.includes('DELETE FROM videos WHERE id')) delete mockState.videos[args[0]];
            if (sql.includes('INSERT INTO render_jobs')) mockState.jobs[args[0]] = { id: args[0], status: args[9] };
            if (sql.includes('UPDATE render_jobs SET status')) if (mockState.jobs[args[1]]) mockState.jobs[args[1]].status = args[0];
            if (sql.includes('DELETE FROM render_jobs WHERE id')) delete mockState.jobs[args[0]];
            return { success: true };
          },
        }),
        first: async () => {
          if (sql.includes("key = 'platform_paused'")) return { value: mockState.paused };
          return null;
        },
      }),
    },
  };

  const pauseRes = await worker.fetch(
    new Request('https://worker.test/api/system/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paused: true }) }),
    mockEnv
  );
  assert.equal((await pauseRes.json()).paused, true);

  const blockedJob = await worker.fetch(
    new Request('https://worker.test/api/jobs/dispatch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Should Fail' }) }),
    mockEnv
  );
  assert.equal(blockedJob.status, 409);

  await worker.fetch(
    new Request('https://worker.test/api/system/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ paused: false }) }),
    mockEnv
  );
  const okJob = await worker.fetch(
    new Request('https://worker.test/api/jobs/dispatch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Now Allowed' }) }),
    mockEnv
  );
  const okJobJson = await okJob.json();
  assert.equal(okJob.status, 201);

  const jobPauseRes = await worker.fetch(
    new Request('https://worker.test/api/jobs/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: okJobJson.jobId, action: 'PAUSE' }) }),
    mockEnv
  );
  assert.equal((await jobPauseRes.json()).status, 'PAUSED');

  const jobDelRes = await worker.fetch(
    new Request('https://worker.test/api/jobs/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: okJobJson.jobId }) }),
    mockEnv
  );
  assert.equal((await jobDelRes.json()).ok, true);
  assert.equal(Object.keys(mockState.jobs).length, 0);

  const vidDelRes = await worker.fetch(
    new Request('https://worker.test/api/videos/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'vid_1' }) }),
    mockEnv
  );
  const vidDelJson = await vidDelRes.json();
  assert.equal(vidDelJson.ok, true);
  assert.equal(vidDelJson.freedBytes, 1234);
  assert.deepEqual(deletedR2, ['episodes/e/shorts/v.mp4', 'episodes/e/shorts/v_thumb.jpg']);
  assert.equal(Object.keys(mockState.videos).length, 0);
});

function createMockAutonomyD1(initial = {}) {
  const state = {
    system_state: { platform_paused: '0', ...(initial.system_state || {}) },
    creators: initial.creators || [],
    outliers: initial.outliers || [],
    render_jobs: initial.render_jobs || [],
    content_packages: initial.content_packages || [],
    videos: initial.videos || [],
  };
  function makeStmt(sql) {
    const stmt = {
      _args: [],
      bind(...args) {
        stmt._args = args;
        return stmt;
      },
      async first() {
        const a = stmt._args;
        if (sql.includes("SELECT value FROM system_state WHERE key = 'platform_paused'")) {
          return { value: state.system_state.platform_paused };
        }
        if (sql.includes('SELECT value FROM system_state WHERE key = ?')) {
          return state.system_state[a[0]] !== undefined ? { value: state.system_state[a[0]] } : null;
        }
        if (sql.includes('SELECT video_id FROM outliers WHERE video_id = ?')) {
          return state.outliers.find((o) => o.video_id === a[0]) || null;
        }
        if (sql.includes('SELECT COUNT(*) AS c FROM render_jobs')) {
          const pending = ['QUEUED', 'DISPATCHED', 'QUEUED_NO_GPU', 'NEEDS_REVIEW'];
          return { c: state.render_jobs.filter((j) => pending.includes(j.status)).length };
        }
        if (sql.includes("SELECT COUNT(*) AS c FROM content_packages WHERE status = 'NEEDS_REVIEW'")) {
          return { c: state.content_packages.filter((p) => p.status === 'NEEDS_REVIEW').length };
        }
        if (sql.includes('SELECT * FROM outliers WHERE channel_id IN')) {
          const ids = a.slice(0, -1);
          const min = a[a.length - 1];
          const used = new Set(state.content_packages.map((p) => p.source_video_id).filter(Boolean));
          const candidates = state.outliers
            .filter((o) => ids.includes(o.channel_id) && o.multiplier >= min && !used.has(o.video_id))
            .sort((x, y) => y.multiplier - x.multiplier || y.views - x.views);
          return candidates[0] || null;
        }
        if (sql.includes('SELECT id, creator_id, title FROM render_jobs WHERE id = ?')) {
          return state.render_jobs.find((j) => j.id === a[0]) || null;
        }
        if (sql.includes('SELECT id FROM creators WHERE id = ?')) {
          return state.creators.find((c) => c.id === a[0]) || null;
        }
        return null;
      },
      async all() {
        if (sql.includes('FROM creators WHERE running = 1')) {
          return { results: state.creators.filter((c) => c.running === 1) };
        }
        return { results: [] };
      },
      async run() {
        const a = stmt._args;
        if (sql.includes('INSERT INTO system_state')) {
          if (sql.includes("'platform_paused'")) state.system_state.platform_paused = a[0];
          else if (sql.includes('VALUES (?, ?, ?)')) state.system_state[a[0]] = a[1];
          return { success: true };
        }
        if (sql.includes('INSERT OR REPLACE INTO outliers')) {
          const row = { video_id: a[0], channel_id: a[1], title: a[2], views: a[3], multiplier: a[4], license: a[5], recommended_mode: a[6] };
          const idx = state.outliers.findIndex((o) => o.video_id === row.video_id);
          if (idx >= 0) state.outliers[idx] = row;
          else state.outliers.push(row);
          return { success: true };
        }
        if (sql.includes('INSERT OR REPLACE INTO content_packages')) {
          const row = {
            id: a[0], creator_id: a[1], job_id: a[2], source_video_id: a[3], topic: a[4], source_url: a[5],
            source_title: a[6], title: a[7], hook_line: a[8], script_body: a[9], loop_bridge: a[10],
            format: a[11], claims_json: a[12], evidence_json: a[13], total_claims: a[14], verified_claims: a[15],
            compliance_passed: a[16], contract_valid: a[17], status: a[18], decision_reason: a[19],
            package_fingerprint: a[20], autonomy_mode: a[21], created_at: a[22], updated_at: a[23],
          };
          const idx = state.content_packages.findIndex((p) => p.id === row.id);
          if (idx >= 0) state.content_packages[idx] = row;
          else state.content_packages.push(row);
          return { success: true };
        }
        if (sql.includes('INSERT INTO render_jobs')) {
          state.render_jobs.push({
            id: a[0], creator_id: a[1], title: a[2], format: a[3], hook_line: a[4],
            script_body: a[5], loop_bridge: a[6], max_cut_sec: a[7], compute_backend: a[8], status: a[9],
          });
          return { success: true };
        }
        if (sql.includes("UPDATE render_jobs SET status = 'DONE'")) {
          const j = state.render_jobs.find((x) => x.id === a[1]);
          if (j) {
            j.status = 'DONE';
            j.media_url = a[0];
          }
          return { success: true };
        }
        if (sql.includes('UPDATE render_jobs SET status = ?')) {
          const j = state.render_jobs.find((x) => x.id === a[1]);
          if (j) j.status = a[0];
          return { success: true };
        }
        if (sql.includes('UPDATE creators SET stage = ?')) {
          const c = state.creators.find((x) => x.id === a[1]);
          if (c) c.stage = a[0];
          return { success: true };
        }
        if (sql.includes('INSERT OR REPLACE INTO videos')) {
          state.videos.push({
            id: a[0], creator_id: a[1], episode_slug: a[2], clip_type: a[3], title: a[4],
            r2_video_key: a[9], r2_thumb_key: a[10], size_bytes: a[11], rights_status: a[12], youtube_status: a[13],
          });
          return { success: true };
        }
        return { success: true };
      },
    };
    return stmt;
  }
  return { state, DB: { prepare: makeStmt } };
}

const AUTONOMY_CHANNEL_ID = 'UC' + 'A'.repeat(22);
const AUTONOMY_QUOTE = 'The Eiffel Tower was completed in 1889 after two years of construction.';

function makeAutonomyFetch({ exactQuote = AUTONOMY_QUOTE, rssViews = { eiffel: 500, low1: 100, low2: 100 } } = {}) {
  const docText =
    'The Eiffel Tower is a wrought-iron lattice tower on the Champ de Mars in Paris, France. ' +
    AUTONOMY_QUOTE +
    ' It was designed by Gustave Eiffel and has become a global cultural icon of France and a recognizable structure worldwide.';
  const rssXml = `<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<entry><yt:videoId>vid_low_1</yt:videoId><yt:channelId>${AUTONOMY_CHANNEL_ID}</yt:channelId><title>Daily Vlog One</title><media:statistics views="${rssViews.low1}"/></entry>
<entry><yt:videoId>vid_eiffel</yt:videoId><yt:channelId>${AUTONOMY_CHANNEL_ID}</yt:channelId><title>How the Eiffel Tower Was Built</title><media:statistics views="${rssViews.eiffel}"/></entry>
<entry><yt:videoId>vid_low_2</yt:videoId><yt:channelId>${AUTONOMY_CHANNEL_ID}</yt:channelId><title>Daily Vlog Two</title><media:statistics views="${rssViews.low2}"/></entry>
</feed>`;
  const script = {
    title: 'How the Eiffel Tower Was Built',
    hookLine: 'A wrought-iron tower changed the Paris skyline.',
    scriptBody:
      'In 1889, Paris unveiled a wrought-iron tower that transformed architecture. ' +
      'It was completed in just two years and quickly became a symbol of French engineering and ambition.',
    loopBridge: 'That engineering legacy still shapes how cities build landmarks.',
    tags: ['eiffel tower', 'history', 'engineering'],
    claims: [
      {
        id: 'c1',
        claimText: 'The Eiffel Tower was completed in 1889 after two years of construction.',
        exactQuote,
      },
    ],
  };
  const calls = [];
  const fetchImpl = async (url) => {
    const u = String(url);
    calls.push(u);
    if (u.includes('youtube.com/feeds/videos.xml')) {
      return new Response(rssXml, { status: 200, headers: { 'content-type': 'application/xml' } });
    }
    if (u.includes('en.wikipedia.org') && u.includes('list=search')) {
      return new Response(JSON.stringify({ query: { search: [{ title: 'Eiffel Tower' }] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.includes('en.wikipedia.org') && u.includes('prop=extracts')) {
      return new Response(
        JSON.stringify({ query: { pages: { '1': { title: 'Eiffel Tower', extract: docText } } } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('generativelanguage.googleapis.com')) {
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(script) }] } }] }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('not found', { status: 404 });
  };
  return { fetchImpl, calls };
}

test('18. Source grounding verbatim verification, HMAC receipts & fail-closed autonomy policy', async () => {
  const sg = await import('../packages/core/src/sourceGrounding.mjs');

  // SSRF guard
  assert.equal(sg.isAllowedSourceUrl('https://en.wikipedia.org/wiki/Eiffel_Tower'), true);
  assert.equal(sg.isAllowedSourceUrl('http://127.0.0.1/admin'), false);
  assert.equal(sg.isAllowedSourceUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(sg.isAllowedSourceUrl('http://192.168.1.10/'), false);
  assert.equal(sg.isAllowedSourceUrl('file:///etc/passwd'), false);
  assert.equal(sg.isAllowedSourceUrl('http://user:pass@example.com/x'), false);

  const docText =
    'The Eiffel Tower is a wrought-iron lattice tower on the Champ de Mars in Paris, France. ' +
    AUTONOMY_QUOTE +
    ' It was designed by Gustave Eiffel and has become a global cultural icon of France and a recognizable structure worldwide.';
  const fakeFetch = async (url) => {
    const u = String(url);
    if (u.includes('list=search')) {
      return new Response(JSON.stringify({ query: { search: [{ title: 'Eiffel Tower' }] } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.includes('prop=extracts')) {
      return new Response(
        JSON.stringify({ query: { pages: { '1': { title: 'Eiffel Tower', extract: docText } } } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('not found', { status: 404 });
  };

  const docs = await sg.resolveTopicGroundingDocuments('Eiffel Tower', null, {
    fetchImpl: fakeFetch,
    now: '2027-01-01T00:00:00.000Z',
  });
  assert.equal(docs.length, 1);
  assert.equal(docs[0].publisher, 'Wikipedia');
  assert.equal(docs[0].httpStatus, 200);
  assert.match(docs[0].contentHash, /^[0-9a-f]{64}$/);

  const secret = 'test_grounding_secret';
  const verified = await sg.buildVerifiedClaims(
    [
      { id: 'c1', claimText: 'Eiffel Tower completed in 1889 after two years.', exactQuote: AUTONOMY_QUOTE },
      { id: 'c2', claimText: 'Fabricated claim.', exactQuote: 'The tower was built in one day by robots.' },
    ],
    docs,
    { secret }
  );
  assert.equal(verified.totalCount, 2);
  assert.equal(verified.verifiedCount, 1);
  assert.equal(verified.allVerified, false);
  assert.equal(verified.allReceiptsSigned, true);

  const goodClaim = verified.claims[0];
  assert.equal(goodClaim.verified, true);
  assert.equal(goodClaim.excerptType, 'verbatim_quote');
  assert.equal(goodClaim.retrievalReceipt.httpStatus, 200);
  assert.equal(await sg.verifyReceiptSignature(goodClaim.retrievalReceipt, secret), true);
  assert.equal(await sg.verifyReceiptSignature(goodClaim.retrievalReceipt, 'wrong_secret'), false);
  assert.equal(verified.claims[1].verified, false);
  assert.equal(verified.claims[1].evidenceStatus, 'unverified');

  // Fail-closed autonomy approval policy
  const passing = {
    autonomyMode: 'AUTONOMOUS',
    passedAllGates: true,
    totalClaims: 1,
    allClaimsVerified: true,
    contractValid: true,
    receiptsSigned: true,
  };
  assert.equal(sg.evaluateAutonomyApproval(passing).autoApproved, true);
  assert.equal(sg.evaluateAutonomyApproval({ ...passing, autonomyMode: 'SUPERVISED' }).autoApproved, false);
  assert.equal(sg.evaluateAutonomyApproval({ ...passing, allClaimsVerified: false }).autoApproved, false);
  assert.equal(sg.evaluateAutonomyApproval({ ...passing, receiptsSigned: false }).autoApproved, false);
  assert.equal(sg.evaluateAutonomyApproval({ ...passing, totalClaims: 0 }).autoApproved, false);
  assert.equal(sg.evaluateAutonomyApproval({ ...passing, contractValid: false }).autoApproved, false);

  const contract = sg.validateGroundedScriptContract({
    title: 'How the Eiffel Tower Was Built',
    hookLine: 'A tower that changed Paris.',
    scriptBody: 'x'.repeat(120),
    claims: [{ claimText: 'Eiffel completed 1889' }],
  });
  assert.equal(contract.valid, true);
  assert.equal(
    sg.validateGroundedScriptContract({ title: 'Hi', scriptBody: 'short', claims: [] }).valid,
    false
  );
});

test('19. Opt-in autonomous channel maintenance: RSS scan, grounding gate, backlog caps', async () => {
  const autonomy = await import('../cloudflare-tg-app/src/autonomy.js');
  const { state, DB } = createMockAutonomyD1({
    creators: [
      {
        id: 'cr_1',
        name: 'History Lab',
        niche: 'History',
        running: 1,
        created_at: '2027-01-01',
        rss_feed_ids: JSON.stringify([AUTONOMY_CHANNEL_ID]),
      },
    ],
  });
  const env = {
    DB,
    PIPELINE_SECRET: 'pipeline_secret_for_tests',
    GEMINI_API_KEY: 'test_gemini_key',
    GEMINI_MODEL: 'gemini-2.5-flash',
  };
  const { fetchImpl } = makeAutonomyFetch();

  // Default is SUPERVISED and invalid mode strings are rejected
  assert.equal(await autonomy.getAutonomyMode(env), 'SUPERVISED');
  await assert.rejects(() => autonomy.setAutonomyMode(env, 'YOLO'), (err) => err.code === 'INVALID_AUTONOMY_MODE');

  // Supervised tick scans RSS only; no packages or jobs are created
  const supervised = await autonomy.runAutonomyTick({ env, fetchImpl, event: { cron: 'test-supervised' } });
  assert.equal(supervised.mode, 'SUPERVISED');
  assert.equal(supervised.skipped, 'AUTONOMY_SUPERVISED');
  assert.equal(supervised.scannedChannels, 1);
  assert.equal(supervised.scanFailures, 0);
  assert.equal(supervised.newOutliers.length, 1);
  assert.equal(supervised.newOutliers[0].video_id, 'vid_eiffel');
  assert.equal(supervised.newOutliers[0].multiplier, 5);
  assert.equal(supervised.packagesCreated, 0);
  assert.equal(state.content_packages.length, 0);
  assert.equal(state.render_jobs.length, 0);

  // Autonomous tick creates a verified grounded package + render job only after opt-in
  assert.equal(await autonomy.setAutonomyMode(env, 'autonomous'), 'AUTONOMOUS');
  const autonomous = await autonomy.runAutonomyTick({ env, fetchImpl, event: { cron: 'test-autonomous' } });
  assert.equal(autonomous.mode, 'AUTONOMOUS');
  assert.equal(autonomous.skipped, null);
  assert.equal(autonomous.packagesCreated, 1);
  assert.equal(autonomous.jobsQueued, 1);
  assert.equal(state.content_packages.length, 1);
  const pkg = state.content_packages[0];
  assert.equal(pkg.status, 'QUEUED');
  assert.equal(pkg.total_claims, 1);
  assert.equal(pkg.verified_claims, 1);
  assert.equal(pkg.compliance_passed, 1);
  assert.equal(pkg.contract_valid, 1);
  assert.equal(state.render_jobs.length, 1);
  assert.equal(state.render_jobs[0].status, 'QUEUED_NO_GPU');
  assert.ok(pkg.job_id);
  assert.equal(pkg.source_video_id, 'vid_eiffel');
  const claims = JSON.parse(pkg.claims_json);
  assert.equal(claims[0].verified, true);
  assert.ok(claims[0].retrievalReceipt.receiptSignature);

  // Backlog cap blocks new work once pending jobs reach MAX_PENDING_JOBS
  const capped = createMockAutonomyD1({
    system_state: { autonomy_mode: 'AUTONOMOUS' },
    creators: [
      {
        id: 'cr_1',
        name: 'History Lab',
        niche: 'History',
        running: 1,
        created_at: '2027-01-01',
        rss_feed_ids: JSON.stringify([AUTONOMY_CHANNEL_ID]),
      },
    ],
    render_jobs: [{ id: 'job_existing', status: 'QUEUED' }],
  });
  const cappedRes = await autonomy.runAutonomyTick({
    env: { ...env, DB: capped.DB, MAX_PENDING_JOBS: '1' },
    fetchImpl,
    event: { cron: 'test-cap' },
  });
  assert.equal(cappedRes.skipped, 'PENDING_JOBS_CAP');
  assert.equal(cappedRes.packagesCreated, 0);
  assert.equal(capped.state.content_packages.length, 0);
  assert.equal(capped.state.render_jobs.length, 1);

  // A fabricated quote fails verbatim verification -> stays NEEDS_REVIEW, no render job
  const badFetch = makeAutonomyFetch({ exactQuote: 'The tower was built in one day by robots.' });
  const unverifiable = createMockAutonomyD1();
  const unvEnv = { ...env, DB: unverifiable.DB };
  const built = await autonomy.buildAutonomousPackage({
    env: unvEnv,
    creator: { id: 'cr_1', name: 'History Lab', niche: 'History' },
    outlier: { video_id: 'vid_eiffel', title: 'How the Eiffel Tower Was Built' },
    mode: 'AUTONOMOUS',
    now: '2027-01-01T00:00:00.000Z',
    fetchImpl: badFetch.fetchImpl,
    secret: env.PIPELINE_SECRET,
  });
  assert.equal(built.autoApproved, false);
  assert.equal(built.status, 'NEEDS_REVIEW');
  assert.equal(built.jobId, null);
  assert.equal(unverifiable.state.render_jobs.length, 0);
  assert.equal(unverifiable.state.content_packages.length, 1);
  assert.equal(unverifiable.state.content_packages[0].status, 'NEEDS_REVIEW');
  assert.equal(unverifiable.state.content_packages[0].verified_claims, 0);

  // Telegram tick summary reports mode, scan, outliers, and skip reasons
  const text = autonomy.formatTickTelegram(supervised, 'Test Tick');
  assert.match(text, /SUPERVISED/);
  assert.match(text, /Supervised mode/);
  assert.match(text, /vid_eiffel|How the Eiffel Tower Was Built/);
});

test('20. Worker autonomy endpoints, pause gate, render-complete video registration & Telegram pack', async () => {
  const workerMod = await import('../cloudflare-tg-app/src/worker.js');
  const worker = workerMod.default;
  const { state, DB } = createMockAutonomyD1({
    system_state: { platform_paused: '0', autonomy_mode: 'SUPERVISED' },
    render_jobs: [{ id: 'job_done_1', creator_id: 'cr_1', title: 'Ready Title', status: 'QUEUED' }],
  });
  const env = {
    DB,
    PIPELINE_SECRET: 'pipe_secret_123',
    TELEGRAM_BOT_TOKEN: '123:abc',
    TELEGRAM_OPERATOR_CHAT_ID: '999',
    WORKER_URL: 'https://worker.test',
    MINI_APP_URL: 'https://tma.test',
  };

  // Invalid autonomy mode rejected; valid mode persisted
  const badModeRes = await worker.fetch(
    new Request('https://worker.test/api/system/autonomy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autonomyMode: 'ROGUE' }),
    }),
    env
  );
  assert.equal(badModeRes.status, 400);
  assert.equal(state.system_state.autonomy_mode, 'SUPERVISED');

  const goodModeRes = await worker.fetch(
    new Request('https://worker.test/api/system/autonomy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autonomyMode: 'autonomous' }),
    }),
    env
  );
  const goodModeJson = await goodModeRes.json();
  assert.equal(goodModeRes.status, 200);
  assert.equal(goodModeJson.autonomyMode, 'AUTONOMOUS');
  assert.equal(state.system_state.autonomy_mode, 'AUTONOMOUS');

  // Health + system state expose autonomy mode and config presence
  const health = await (await worker.fetch(new Request('https://worker.test/health'), env)).json();
  assert.equal(health.autonomyMode, 'AUTONOMOUS');
  assert.equal(health.geminiConfigured, false);
  const sys = await (await worker.fetch(new Request('https://worker.test/api/system/state'), env)).json();
  assert.equal(sys.autonomyMode, 'AUTONOMOUS');
  assert.equal(sys.paused, false);

  // Pause blocks manual maintenance pass with 409
  state.system_state.platform_paused = '1';
  const pausedRun = await worker.fetch(
    new Request('https://worker.test/api/autonomy/run', { method: 'POST', body: '{}' }),
    env
  );
  assert.equal(pausedRun.status, 409);
  state.system_state.platform_paused = '0';

  // Render-complete webhook requires auth
  const unauthHook = await worker.fetch(
    new Request('https://worker.test/api/webhook/render-complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: 'job_done_1' }),
    }),
    env
  );
  assert.equal(unauthHook.status, 401);

  const originalFetch = globalThis.fetch;
  const telegramCalls = [];
  globalThis.fetch = async (url, init = {}) => {
    telegramCalls.push({ url: String(url), body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 1 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const hookRes = await worker.fetch(
      new Request('https://worker.test/api/webhook/render-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer pipe_secret_123' },
        body: JSON.stringify({
          jobId: 'job_done_1',
          title: 'Ready Title',
          creatorId: 'cr_1',
          r2VideoKey: 'renders/job_done_1.mp4',
          r2ThumbKey: 'renders/job_done_1.jpg',
          mediaUrl: 'https://cdn.test/renders/job_done_1.mp4',
          description: 'Grounded description',
          tags: ['history'],
          hashtags: ['#history'],
          sizeBytes: 4321,
          rightsStatus: 'ORIGINAL',
          episodeSlug: 'ready_title',
        }),
      }),
      env
    );
    const hookJson = await hookRes.json();
    assert.equal(hookRes.status, 200);
    assert.equal(hookJson.ok, true);
    assert.equal(hookJson.notified, true);
    assert.equal(hookJson.videoId, 'vid_job_done_1');
    assert.equal(state.videos.length, 1);
    assert.equal(state.videos[0].id, 'vid_job_done_1');
    assert.equal(state.videos[0].r2_video_key, 'renders/job_done_1.mp4');
    assert.equal(state.videos[0].youtube_status, 'READY');
    const doneJob = state.render_jobs.find((j) => j.id === 'job_done_1');
    assert.equal(doneJob.status, 'DONE');
    assert.equal(doneJob.media_url, 'https://cdn.test/renders/job_done_1.mp4');
    assert.equal(telegramCalls.length, 1);
    assert.match(telegramCalls[0].url, /api\.telegram\.org\/bot123:abc\/sendMessage$/);
    assert.match(telegramCalls[0].body.text, /Export Pack Ready/);
    assert.match(telegramCalls[0].body.text, /Ready Title/);
    assert.ok(telegramCalls[0].body.reply_markup.inline_keyboard[0][0].url.includes('renders/job_done_1.mp4'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('21. Kaggle/external worker pull queue, R2 upload proxy & fail-job endpoints', async () => {
  const worker = (await import('../cloudflare-tg-app/src/worker.js')).default;
  const uploaded = {};
  const jobs = [
    { id: 'job_k1', creator_id: 'cr_1', title: 'Kaggle Render Test', format: '9:16', status: 'QUEUED_NO_GPU', created_at: '2027-01-01 00:00:00' },
  ];
  let paused = '1';
  const env = {
    PIPELINE_SECRET: 'k_secret_456',
    MEDIA_BUCKET: {
      put: async (k, body, opts) => {
        uploaded[k] = { size: body.byteLength, ct: opts?.httpMetadata?.contentType };
      },
    },
    DB: {
      prepare: (sql) => {
        const exec = (args = []) => ({
          first: async () => {
            if (sql.includes("key = 'platform_paused'")) return { value: paused };
            if (sql.includes('FROM render_jobs WHERE status IN')) return jobs.find((j) => j.status === 'QUEUED' || j.status === 'QUEUED_NO_GPU') || null;
            if (sql.includes('FROM creators WHERE id')) return { id: 'cr_1', name: 'Test Creator', telegram_topic_id: 7 };
            return null;
          },
          run: async () => {
            if (sql.includes("SET status = 'RENDERING'")) {
              const j = jobs.find((x) => x.id === args[0] && (x.status === 'QUEUED' || x.status === 'QUEUED_NO_GPU'));
              if (!j) return { meta: { changes: 0 } };
              j.status = 'RENDERING';
              return { meta: { changes: 1 } };
            }
            if (sql.includes("SET status = 'FAILED'")) {
              const j = jobs.find((x) => x.id === args[0]);
              if (j) j.status = 'FAILED';
              return { meta: { changes: j ? 1 : 0 } };
            }
            return { meta: { changes: 0 } };
          },
        });
        return { ...exec([]), bind: (...args) => exec(args) };
      },
    },
  };

  // Fail-closed 401 checks
  assert.equal((await worker.fetch(new Request('https://worker.test/api/worker/claim-job', { method: 'POST' }), env)).status, 401);
  assert.equal((await worker.fetch(new Request('https://worker.test/api/worker/upload-media?key=renders/j/v.mp4', { method: 'PUT', body: new Uint8Array([1]) }), env)).status, 401);
  assert.equal((await worker.fetch(new Request('https://worker.test/api/worker/fail-job', { method: 'POST', body: '{}' }), env)).status, 401);

  const auth = { Authorization: 'Bearer k_secret_456' };
  // Respects global Pause
  const pausedClaim = await (await worker.fetch(new Request('https://worker.test/api/worker/claim-job', { method: 'POST', headers: auth }), env)).json();
  assert.equal(pausedClaim.paused, true);
  assert.equal(pausedClaim.job, null);

  // Active claim transitions job to RENDERING
  paused = '0';
  const claim = await (await worker.fetch(new Request('https://worker.test/api/worker/claim-job', { method: 'POST', headers: auth }), env)).json();
  assert.equal(claim.job.id, 'job_k1');
  assert.equal(claim.job.status, 'RENDERING');
  assert.equal(claim.creator.name, 'Test Creator');

  // Rejects non-renders/ and traversal keys
  const badKey = await worker.fetch(new Request('https://worker.test/api/worker/upload-media?key=episodes/x.mp4', { method: 'PUT', headers: auth, body: new Uint8Array([1, 2]) }), env);
  assert.equal(badKey.status, 400);

  // Uploads valid renders/ MP4
  const upRes = await worker.fetch(
    new Request('https://worker.test/api/worker/upload-media?key=renders/job_k1/video.mp4', {
      method: 'PUT',
      headers: { ...auth, 'Content-Type': 'video/mp4' },
      body: new Uint8Array([1, 2, 3, 4, 5]),
    }),
    env
  );
  assert.equal(upRes.status, 200);
  assert.equal(uploaded['renders/job_k1/video.mp4'].size, 5);
  assert.equal(uploaded['renders/job_k1/video.mp4'].ct, 'video/mp4');

  // Marks failed job FAILED
  const failRes = await worker.fetch(
    new Request('https://worker.test/api/worker/fail-job', {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobId: 'job_k1', reason: 'test' }),
    }),
    env
  );
  assert.equal(failRes.status, 200);
  assert.equal(jobs[0].status, 'FAILED');

  // Personal DM strips message_thread_id; forum supergroup (-100...) preserves it
  const sentPayloads = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init = {}) => {
    sentPayloads.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ ok: true, result: { message_id: 9 } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    await worker.fetch(
      new Request('https://worker.test/api/webhook/render-complete', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: 'job_dm', title: 'DM Alert', topicThreadId: 108 }),
      }),
      { ...env, TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_OPERATOR_CHAT_ID: '8776611930' }
    );
    await worker.fetch(
      new Request('https://worker.test/api/webhook/render-complete', {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId: 'job_fg', title: 'Forum Alert', topicThreadId: 108 }),
      }),
      { ...env, TELEGRAM_BOT_TOKEN: '123:abc', TELEGRAM_OPERATOR_CHAT_ID: '-1001234567890' }
    );
    assert.equal(sentPayloads[0].message_thread_id, undefined);
    assert.equal(sentPayloads[1].message_thread_id, 108);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('22. EDL Compiler expands short topics into validated multi-shot storyboards', async () => {
  const { compileJobEdl, validateEdl } = await import('../cloudflare-tg-app/src/edlCompiler.js');

  // Deterministic fallback expands even a minimal topic into >= 8 distinct shots
  const fallback = await compileJobEdl({ title: 'The Hidden Gold Vault Under Manhattan', format: '9:16', apiKey: '' });
  assert.equal(fallback.compiler, 'DETERMINISTIC_FALLBACK');
  assert.ok(fallback.shots.length >= 10);
  assert.equal(fallback.shots[0].type, 'HOOK');
  assert.equal(fallback.shots[fallback.shots.length - 1].type, 'LOOP_OUTRO');
  assert.equal(validateEdl(fallback).valid, true);

  // Rejects junk/short EDL
  assert.equal(validateEdl({ format: '9:16', fullNarration: 'too short', shots: [{ visualQuery: 'a', narration: 'b' }] }).valid, false);

  // Parses mocked Gemini 2.5 Flash JSON response cleanly
  const mockShots = Array.from({ length: 10 }, (_, i) => ({
    type: i === 0 ? 'HOOK' : i === 9 ? 'LOOP_OUTRO' : 'ESCALATION',
    durationSec: 3.5,
    narration: `This is sentence number ${i + 1} explaining how the vault seals itself tightly underground.`,
    onScreenText: `STEP ${i + 1}`,
    visualQuery: `underground vault steel door ${i + 1}`,
  }));
  const mockFetch = async () =>
    new Response(
      JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ title: 'Gold Vault', description: 'Desc', tags: ['gold'], hashtags: ['#shorts'], shots: mockShots }) }] } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  const live = await compileJobEdl({ title: 'Gold Vault', format: '9:16', apiKey: 'fake_key', fetchImpl: mockFetch });
  assert.equal(live.compiler, 'GEMINI_2_5_FLASH');
  assert.equal(live.shots.length, 10);
  assert.equal(validateEdl(live).valid, true);

  // Surfaces sanitized compilerError when Gemini returns non-200
  const errFetch = async () => new Response('quota', { status: 403 });
  const fallbackErr = await compileJobEdl({ title: 'Gold Vault', format: '9:16', apiKey: 'fake_key', fetchImpl: errFetch });
  assert.equal(fallbackErr.compiler, 'DETERMINISTIC_FALLBACK');
  assert.equal(fallbackErr.compilerError, 'GEMINI_HTTP_403');

  // OpenRouter primary (`openrouter/free`) succeeds and takes precedence over Gemini
  const orFetch = async () =>
    new Response(
      JSON.stringify({
        model: 'nvidia/nemotron-test:free',
        choices: [{ message: { content: JSON.stringify({ title: 'Gold Vault', description: 'Desc', tags: ['gold'], hashtags: ['#shorts'], shots: mockShots }) } }],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  const orEdl = await compileJobEdl({ title: 'Gold Vault', format: '9:16', openrouterApiKey: 'or_fake', apiKey: 'gem_fake', fetchImpl: orFetch });
  assert.ok(orEdl.compiler.startsWith('OPENROUTER:'));
  assert.equal(orEdl.shots.length, 10);
});

test('23. Compliant Outlier DNA Cloner & Fail-Closed License Gate', async () => {
  const { extractOutlierDna, evaluateSourceLicense } = await import('../cloudflare-tg-app/src/cloner.js');

  const dna = extractOutlierDna({
    sourceVideoId: 'abc123',
    title: 'Why 94% of Deep Sea Submarines Fail',
    views: 500000,
    multiplier: 8.4,
    niche: 'Ocean Engineering',
    format: '9:16',
  });
  assert.equal(dna.mode, 'OUTLIER_DNA_CLONE');
  assert.equal(dna.reusesThirdPartyMedia, false);
  assert.equal(dna.hookArchetype, 'CURIOSITY_CONTRARIAN');
  assert.ok(dna.beatBlueprint.length >= 6);

  // Blocks STANDARD_YOUTUBE
  assert.equal(evaluateSourceLicense({ license: 'STANDARD_YOUTUBE' }).allowed, false);
  // Blocks Content ID evasion flags even on CC0
  assert.equal(evaluateSourceLicense({ license: 'CC0', renderFlags: { mirrorFlip: true } }).status, 'BLOCKED_EVASION');
  // Blocks CC-BY without attribution
  assert.equal(evaluateSourceLicense({ license: 'CC-BY-4.0' }).status, 'MISSING_ATTRIBUTION');
  // Clears CC-BY-4.0 with attribution
  assert.equal(evaluateSourceLicense({ license: 'CC-BY-4.0', attributionText: 'Credit: NASA / CC-BY-4.0' }).allowed, true);
  // Clears AUTHORIZED_BOUNTY with campaign id
  assert.equal(evaluateSourceLicense({ license: 'AUTHORIZED_BOUNTY', bountyCampaignId: 'b_1' }).allowed, true);
});

test('24. Phase 4 Worker Hardening: operator auth, bandit persistence, prune & cloner routes', async () => {
  const worker = (await import('../cloudflare-tg-app/src/worker.js')).default;
  const weights = new Map();
  const deletedR2 = [];
  const videos = [
    { id: 'v_old', r2_video_key: 'renders/old/video.mp4', r2_thumb_key: 'renders/old/thumb.jpg', size_bytes: 5000, youtube_status: 'UPLOADED', uploaded_at: '2026-01-01 00:00:00' },
  ];
  const env = {
    PIPELINE_SECRET: 'op_secret_789',
    REQUIRE_OPERATOR_AUTH: '1',
    MEDIA_BUCKET: { delete: async (k) => deletedR2.push(k) },
    DB: {
      prepare: (sql) => {
        const exec = (args = []) => ({
          first: async () => null,
          all: async () => {
            if (sql.includes('FROM bandit_weights')) return { results: [...weights.values()] };
            if (sql.includes('FROM videos WHERE youtube_status')) return { results: videos };
            return { results: [] };
          },
          run: async () => {
            if (sql.includes('INSERT INTO bandit_weights')) {
              const [creator_id, arm, alpha, beta] = args;
              weights.set(`${creator_id}:${arm}`, { creator_id, arm, alpha, beta });
            }
            return { meta: { changes: 1 } };
          },
        });
        return { ...exec([]), bind: (...args) => exec(args) };
      },
    },
  };

  // Strict 401 when REQUIRE_OPERATOR_AUTH=1 and no token provided
  const unauth = await worker.fetch(
    new Request('https://w.test/api/cloner/dna', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Test' }) }),
    env
  );
  assert.equal(unauth.status, 401);

  const auth = { Authorization: 'Bearer op_secret_789', 'Content-Type': 'application/json' };
  const dnaRes = await worker.fetch(new Request('https://w.test/api/cloner/dna', { method: 'POST', headers: auth, body: JSON.stringify({ title: 'Why Vaults Seal' }) }), env);
  assert.equal(dnaRes.status, 200);
  assert.equal((await dnaRes.json()).dna.mode, 'OUTLIER_DNA_CLONE');

  const licBlock = await worker.fetch(new Request('https://w.test/api/cloner/license-check', { method: 'POST', headers: auth, body: JSON.stringify({ license: 'STANDARD_YOUTUBE' }) }), env);
  assert.equal(licBlock.status, 403);

  const csvRes = await worker.fetch(
    new Request('https://w.test/api/analytics/csv', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ creatorId: 'cr_1', csvText: 'Title,Views,CTR,APV\nHidden Vault,50000,9.5,82' }),
    }),
    env
  );
  const csvData = await csvRes.json();
  assert.equal(csvData.persistedCount, 1);
  assert.equal(weights.size, 1);

  const banditRes = await (await worker.fetch(new Request('https://w.test/api/bandit'), env)).json();
  assert.equal(banditRes.weights.length, 1);

  const pruneRes = await (await worker.fetch(new Request('https://w.test/api/videos/prune-uploaded', { method: 'POST', headers: auth, body: JSON.stringify({ olderThanDays: 7 }) }), env)).json();
  assert.equal(pruneRes.deletedCount, 1);
  assert.equal(deletedR2.length, 2);
});

test('25. HyperFrames templates & desktop assisted publisher sheet', async () => {
  for (const name of ['science-archive', 'tech-ai-lab', 'podcast-clip']) {
    const p = path.resolve(`templates/hyperframes/${name}/index.html`);
    assert.ok(fs.existsSync(p), `Missing template ${p}`);
    const html = fs.readFileSync(p, 'utf8');
    assert.ok(html.includes(`data-composition-id="${name}"`));
    assert.ok(html.includes('data-width="1080"') && html.includes('data-height="1920"'));
    assert.ok(html.includes('window.__applyShot'));
  }

  const { buildAssistedUploadSheet } = await import('../scripts/publish_desktop.mjs');
  const sheet = buildAssistedUploadSheet({
    id: 'vid_demo',
    clipType: 'SHORT',
    rightsStatus: 'ORIGINAL_SYNTHETIC',
    sizeBytes: 7460691,
    title: 'The Hidden Gold Vault Under Manhattan',
    description: 'Fast breakdown.',
    tags: ['vault', 'gold'],
    hashtags: ['#shorts'],
    downloadUrl: 'https://example.test/video.mp4',
  });
  assert.ok(sheet.includes('The Hidden Gold Vault Under Manhattan'));
  assert.ok(sheet.includes('Altered or synthetic content'));
});
