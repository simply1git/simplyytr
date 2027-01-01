/**
 * SIMPLYYTR 5.2 — Compliant Outlier DNA Cloner & Licensed Clip Gate
 *
 * Two strictly policy-compliant modes:
 *   Mode A — OUTLIER_DNA_CLONE:
 *     Extracts structural DNA (hook archetype, pacing rhythm, retention beats,
 *     original topic angle) from an outlier title/metadata/transcript. Zero
 *     third-party pixels or copyrighted audio are copied.
 *
 *   Mode B — AUTHORIZED_CLIP_GATE:
 *     Fail-closed license validator for CC-BY / CC0 / Public Domain /
 *     explicitly authorized bounty campaigns. Blocks STANDARD_YOUTUBE and
 *     evasion flags (Content ID scrambling, cropping tricks, pitch shifting).
 */

const ALLOWED_REUSE_LICENSES = new Set([
  'CC-BY',
  'CC-BY-4.0',
  'CC-BY-3.0',
  'CC0',
  'PUBLIC_DOMAIN',
  'AUTHORIZED_BOUNTY',
  'OWNED_ORIGINAL',
]);

const FORBIDDEN_EVASION_FLAGS = [
  'colorScramble',
  'mirrorFlip',
  'pitchShift',
  'borderCropEvasion',
  'speedWarpEvasion',
];

export function detectHookArchetype(title = '') {
  const t = String(title).trim();
  if (/^\d+\s+|top\s+\d+/i.test(t)) return 'NUMBERED_LIST_GAP';
  if (/\b(why|how|secret|hidden|nobody|never|truth|mistake|fail)/i.test(t)) return 'CURIOSITY_CONTRARIAN';
  if (/\b(vs\.?|versus|compared|better than)/i.test(t)) return 'HIGH_CONTRAST_COMPARISON';
  if (/\$\d+|\d+%|\d+x\b/i.test(t)) return 'QUANTIFIED_STAKES';
  return 'DIRECT_PROMISE';
}

/**
 * Mode A: Extract structural DNA only (no copyrighted media reused).
 */
export function extractOutlierDna({
  sourceVideoId = '',
  title = '',
  views = 0,
  multiplier = 1,
  niche = 'Documentary & Engineering',
  format = '9:16',
} = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) {
    throw Object.assign(new Error('source title is required'), { code: 'INVALID_TITLE' });
  }
  const hookArchetype = detectHookArchetype(cleanTitle);
  const isLong = format === '16:9';
  const targetCutSec = isLong ? 4.2 : 2.8;
  const targetShots = isLong ? 16 : 11;

  const beatBlueprint = isLong
    ? ['COLD_OPEN_STAKES', 'OPEN_LOOP', 'ORIGIN_CONTEXT', 'MECHANISM_1', 'DATA_PROOF', 'RE_HOOK', 'TWIST_ESCALATION', 'PAYOFF_SUMMARY']
    : ['HOOK_0_2S', 'CONTEXT_FAST', 'STAKES_ESCALATION', 'STAT_REVEAL', 'MID_TWIST', 'CLIMAX_ANSWER', 'LOOP_BRIDGE'];

  const originalAnglePrompt = [
    `Write an 100% ORIGINAL ${isLong ? 'long-form' : 'short-form'} script in niche "${niche}"`,
    `using the "${hookArchetype}" structural archetype inspired by the pacing of "${cleanTitle}".`,
    `Do NOT copy sentences, frames, or audio from the source video. Bring fresh verified facts and visual queries.`,
  ].join(' ');

  return {
    mode: 'OUTLIER_DNA_CLONE',
    rightsStatus: 'ORIGINAL_INSPIRED',
    reusesThirdPartyMedia: false,
    sourceVideoId: String(sourceVideoId || ''),
    sourceTitle: cleanTitle,
    sourceMultiplier: Number(multiplier || 1),
    sourceViews: Number(views || 0),
    hookArchetype,
    recommendedFormat: isLong ? '16:9' : '9:16',
    targetCutSec,
    targetShots,
    beatBlueprint,
    recommendedTemplate: niche.toLowerCase().includes('tech') || niche.toLowerCase().includes('ai')
      ? 'tech-ai-lab'
      : 'science-archive',
    originalAnglePrompt,
  };
}

/**
 * Mode B: Fail-closed license & compliance gate before any clip download/render.
 */
export function evaluateSourceLicense({
  license = 'STANDARD_YOUTUBE',
  attributionText = '',
  hasWrittenPermission = false,
  bountyCampaignId = '',
  renderFlags = {},
} = {}) {
  const normLicense = String(license || 'STANDARD_YOUTUBE').trim().toUpperCase().replace(/\s+/g, '_');

  const evasionDetected = FORBIDDEN_EVASION_FLAGS.filter((flag) => Boolean(renderFlags?.[flag]));
  if (evasionDetected.length > 0) {
    return {
      allowed: false,
      status: 'BLOCKED_EVASION',
      license: normLicense,
      reason: `Forbidden Content ID evasion flags detected: ${evasionDetected.join(', ')}`,
      requiresAttribution: false,
    };
  }

  if (normLicense === 'AUTHORIZED_BOUNTY') {
    if (!hasWrittenPermission && !String(bountyCampaignId || '').trim()) {
      return {
        allowed: false,
        status: 'VERIFY_RIGHTS',
        license: normLicense,
        reason: 'AUTHORIZED_BOUNTY requires a bountyCampaignId or written permission proof.',
        requiresAttribution: true,
      };
    }
    return {
      allowed: true,
      status: 'AUTHORIZED_BOUNTY_CLEARED',
      license: normLicense,
      reason: 'Cleared under authorized bounty campaign terms.',
      requiresAttribution: true,
      attributionCredit: String(attributionText || `Authorized clip via campaign ${bountyCampaignId}`).trim(),
    };
  }

  if (!ALLOWED_REUSE_LICENSES.has(normLicense)) {
    return {
      allowed: false,
      status: 'BLOCKED_COPYRIGHT',
      license: normLicense,
      reason: `License "${normLicense}" is not cleared for clip reuse. Use Mode A (OUTLIER_DNA_CLONE) instead.`,
      requiresAttribution: false,
    };
  }

  const requiresAttribution = normLicense.startsWith('CC-BY');
  if (requiresAttribution && !String(attributionText || '').trim()) {
    return {
      allowed: false,
      status: 'MISSING_ATTRIBUTION',
      license: normLicense,
      reason: `${normLicense} requires explicit attributionText before clipping.`,
      requiresAttribution: true,
    };
  }

  return {
    allowed: true,
    status: normLicense === 'OWNED_ORIGINAL' ? 'ORIGINAL_CLEARED' : 'LICENSE_CLEARED',
    license: normLicense,
    reason: `Cleared under ${normLicense}.`,
    requiresAttribution,
    attributionCredit: String(attributionText || `${normLicense} source material`).trim(),
  };
}
