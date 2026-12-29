/**
 * SIMPLYYTR 4.6 — Outlier Ingestion, Viral DNA Cloning & Transformative Remix Engine
 *
 * Allows specific channels to avoid starting from scratch by discovering
 * high-performing outlier videos from other channels and routing them through
 * one of 4 copyright-safe, YPP-compliant production modes:
 *   1. OUTLIER_DNA_CLONE          (0% reused footage; clones hook/pacing/structure into 100% original video)
 *   2. AUTHORIZED_BOUNTY_CLIPPING (Creator-licensed paid clipping bounties)
 *   3. CC_BY_CURATED              (YouTube Creative Commons licensed footage + original narration + attribution)
 *   4. TRANSFORMATIVE_COMMENTARY  (Strict <=7s bounded clips + >=65% original commentary + audio strip + visual overlay)
 *
 * Raw re-uploads of standard-license videos are hard-blocked to prevent
 * Content ID claims, copyright strikes, and YouTube Inauthentic Content demonetization.
 */

export const CHANNEL_SOURCE_MODES = Object.freeze({
  ORIGINAL_FROM_SCRATCH: 'ORIGINAL_FROM_SCRATCH',
  AUTHORIZED_BOUNTY_CLIPPING: 'AUTHORIZED_BOUNTY_CLIPPING',
  OUTLIER_DNA_CLONE: 'OUTLIER_DNA_CLONE',
  CC_BY_CURATED: 'CC_BY_CURATED',
  TRANSFORMATIVE_COMMENTARY: 'TRANSFORMATIVE_COMMENTARY',
});

export const TRANSFORMATIVE_GUARDRAILS = Object.freeze({
  MAX_CONTINUOUS_CLIP_SEC: 7.0,
  MIN_ORIGINAL_NARRATION_RATIO: 0.65,
  MAX_SOURCE_FOOTAGE_RATIO: 0.35,
  REQUIRED_VISUAL_TRANSFORMS: ['SPLIT_SCREEN', 'PIP_COMMENTARY', 'DYNAMIC_ZOOM_CALLOUT', 'ANALYTICAL_HUD'],
});

/**
 * Scores candidate videos from competitor or niche channels to find true outliers
 * (videos significantly outperforming their own channel's baseline).
 */
export function scoreOutlierCandidates(
  candidates = [],
  { minMultiplier = 3.0, minViews = 50000, requireCreativeCommons = false } = {}
) {
  return candidates
    .map((v) => {
      const views = Number(v.views || 0);
      const channelAvg = Math.max(1, Number(v.channelAvgViews || 1));
      const ageHours = Math.max(1, Number(v.ageHours || 24));
      const outlierMultiplier = Number((views / channelAvg).toFixed(2));
      const velocityPerHour = Math.round(views / ageHours);
      const license = v.license || 'STANDARD_YOUTUBE';

      const recommendedMode =
        license === 'CREATIVE_COMMONS'
          ? CHANNEL_SOURCE_MODES.CC_BY_CURATED
          : v.bountyCampaignId
            ? CHANNEL_SOURCE_MODES.AUTHORIZED_BOUNTY_CLIPPING
            : CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE;

      const eligible =
        views >= minViews &&
        outlierMultiplier >= minMultiplier &&
        (!requireCreativeCommons || license === 'CREATIVE_COMMONS');

      return {
        videoId: v.videoId,
        channelTitle: v.channelTitle || 'Unknown Channel',
        title: v.title || '',
        views,
        channelAvgViews: channelAvg,
        outlierMultiplier,
        velocityPerHour,
        license,
        recommendedMode,
        eligible,
      };
    })
    .filter((v) => v.eligible)
    .sort((a, b) => b.outlierMultiplier * Math.log10(b.views + 10) - a.outlierMultiplier * Math.log10(a.views + 10));
}

/**
 * Extracts a 100% copyright-free Viral DNA Blueprint from an outlier video's
 * metadata and transcript so the channel can generate a superior original version.
 */
export function extractViralDnaBlueprint(outlierVideo, transcriptSegments = []) {
  const hookWindow = transcriptSegments.filter((s) => Number(s.startSec || 0) < 3.5);
  const hookText = hookWindow.map((s) => s.text).join(' ').trim() || outlierVideo.title || '';
  const totalSec = transcriptSegments.reduce((acc, s) => Math.max(acc, Number(s.endSec || 0)), 0) || 45;
  const avgBeatSec =
    transcriptSegments.length > 0 ? Number((totalSec / transcriptSegments.length).toFixed(2)) : 2.8;

  const titlePattern = /\d+/.test(outlierVideo.title || '')
    ? 'SPECIFIC_NUMBER_CURIOSITY_GAP'
    : /\?/.test(outlierVideo.title || '')
      ? 'DIRECT_QUESTION_HOOK'
      : 'CONTRARIAN_REVEAL';

  return {
    sourceVideoId: outlierVideo.videoId,
    sourceOutlierMultiplier: outlierVideo.outlierMultiplier || 1,
    channelMode: CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE,
    reusedSourceFootageSec: 0,
    hookFormula: {
      observedHook: hookText,
      titlePattern,
      targetHookMaxSec: 2.5,
      directive: 'Rewrite with a sharper contrast hook and zero copied phrasing; escalate stakes every 3.0s.',
    },
    pacingBlueprint: {
      observedAvgBeatSec: avgBeatSec,
      targetMaxShotSec: Math.min(3.2, Math.max(1.8, avgBeatSec)),
      recommendedVisualEngine: 'VEO_3_HERO_PLUS_IMAGEN_BROLL',
    },
    commentGapAngle:
      outlierVideo.topCommentQuestion ||
      'Address the top unanswered viewer question in the final 15% before the seamless loop bridge.',
  };
}

/**
 * Hard Anti-Strike & YPP Transformative Compliance Gate.
 * Blocks raw re-uploads and verifies every legal/monetization requirement per mode.
 */
export function validateTransformativeRemix(plan) {
  const errors = [];
  const warnings = [];
  const mode = plan?.channelMode;

  if (!mode || !Object.values(CHANNEL_SOURCE_MODES).includes(mode)) {
    return { approved: false, riskLevel: 'CRITICAL', errors: ['UNKNOWN_CHANNEL_SOURCE_MODE'], warnings };
  }

  if (plan.rawReupload === true) {
    errors.push('REJECT_RAW_REUPLOAD: Direct re-uploads violate YouTube Copyright & Inauthentic Content policies.');
  }

  if (mode === CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE) {
    if (Number(plan.reusedSourceFootageSec || 0) > 0) {
      errors.push('DNA_CLONE_MUST_USE_ZERO_SOURCE_FOOTAGE');
    }
  }

  if (mode === CHANNEL_SOURCE_MODES.AUTHORIZED_BOUNTY_CLIPPING) {
    if (!plan.bountyCampaignId || plan.creatorLicenseGranted !== true) {
      errors.push('MISSING_CREATOR_BOUNTY_LICENSE');
    }
  }

  if (mode === CHANNEL_SOURCE_MODES.CC_BY_CURATED) {
    if (plan.sourceLicense !== 'CREATIVE_COMMONS') {
      errors.push('SOURCE_NOT_CREATIVE_COMMONS_LICENSED');
    }
    if (!plan.attributionText || !plan.attributionText.includes('CC BY')) {
      errors.push('MISSING_CC_BY_ATTRIBUTION');
    }
    if (Number(plan.originalNarrationRatio || 0) < 0.4) {
      warnings.push('LOW_ORIGINAL_COMMENTARY_RATIO: Add voiceover/analysis to avoid YPP Reused Content flags.');
    }
  }

  if (mode === CHANNEL_SOURCE_MODES.TRANSFORMATIVE_COMMENTARY) {
    const cuts = Array.isArray(plan.sourceCuts) ? plan.sourceCuts : [];
    const maxClip = cuts.reduce((m, c) => Math.max(m, Number(c.endSec || 0) - Number(c.startSec || 0)), 0);
    if (maxClip > TRANSFORMATIVE_GUARDRAILS.MAX_CONTINUOUS_CLIP_SEC) {
      errors.push(
        `CONTINUOUS_CLIP_EXCEEDS_${TRANSFORMATIVE_GUARDRAILS.MAX_CONTINUOUS_CLIP_SEC}S_CAP (got ${maxClip.toFixed(1)}s)`
      );
    }
    if (Number(plan.originalNarrationRatio || 0) < TRANSFORMATIVE_GUARDRAILS.MIN_ORIGINAL_NARRATION_RATIO) {
      errors.push(
        `ORIGINAL_NARRATION_BELOW_${Math.round(TRANSFORMATIVE_GUARDRAILS.MIN_ORIGINAL_NARRATION_RATIO * 100)}PCT`
      );
    }
    if (plan.sourceAudioDuckedOrStripped !== true) {
      errors.push('SOURCE_AUDIO_MUST_BE_STRIPPED_OR_DUCKED_TO_AVOID_MUSIC_CONTENT_ID');
    }
    if (!TRANSFORMATIVE_GUARDRAILS.REQUIRED_VISUAL_TRANSFORMS.includes(plan.visualTransform)) {
      errors.push('MISSING_MANDATORY_VISUAL_TRANSFORMATION_OVERLAY');
    }
  }

  return {
    approved: errors.length === 0,
    riskLevel: errors.length > 0 ? 'HIGH_REJECT' : warnings.length > 0 ? 'MEDIUM_REVIEW' : 'LOW_SAFE',
    errors,
    warnings,
  };
}

/**
 * Builds a complete, compliance-checked remix plan for a channel.
 */
export function buildTransformativeRemixPlan({
  channelMode,
  outlierVideo,
  sourceCuts = [],
  originalNarrationRatio = 0.75,
  visualTransform = 'DYNAMIC_ZOOM_CALLOUT',
  bountyCampaignId = null,
  creatorLicenseGranted = false,
}) {
  const attributionText =
    channelMode === CHANNEL_SOURCE_MODES.CC_BY_CURATED
      ? `Source footage: "${outlierVideo.title}" by ${outlierVideo.channelTitle} (https://youtu.be/${outlierVideo.videoId}) — licensed under CC BY 4.0.`
      : channelMode === CHANNEL_SOURCE_MODES.TRANSFORMATIVE_COMMENTARY
        ? `Commentary & visual analysis referencing ${outlierVideo.channelTitle} (https://youtu.be/${outlierVideo.videoId}).`
        : '';

  const normalizedCuts =
    channelMode === CHANNEL_SOURCE_MODES.OUTLIER_DNA_CLONE
      ? []
      : sourceCuts.map((c, idx) => ({
          cutIndex: idx + 1,
          startSec: Number(c.startSec),
          endSec: Number(c.endSec),
          durationSec: Number((Number(c.endSec) - Number(c.startSec)).toFixed(2)),
          commentaryOverlay: c.commentaryOverlay || `Beat #${idx + 1} Analysis`,
        }));

  const reusedSourceFootageSec = normalizedCuts.reduce((sum, c) => sum + c.durationSec, 0);

  const plan = {
    channelMode,
    sourceVideoId: outlierVideo.videoId,
    sourceLicense: outlierVideo.license || 'STANDARD_YOUTUBE',
    bountyCampaignId,
    creatorLicenseGranted,
    sourceCuts: normalizedCuts,
    reusedSourceFootageSec,
    originalNarrationRatio,
    sourceAudioDuckedOrStripped: true,
    visualTransform,
    attributionText,
    rawReupload: false,
  };

  const compliance = validateTransformativeRemix(plan);
  return { ...plan, compliance };
}
