/**
 * SIMPLYYTR 3.0 — Policy, Ad-Safety & Originality Compliance Gate
 *
 * Fixes v2 bugs:
 *  1. Preserves regex capture groups ($1) properly instead of outputting literal "$1".
 *  2. Enforces YouTube 2025-2026 "Inauthentic Content" & "Reused Content" originality rules.
 *  3. Blocks copyright-evasion anti-patterns (colorScramble, clone_avatar, raw third-party clips).
 *  4. Automatically determines `status.containsSyntheticMedia` for YouTube Data API v3.
 */

const AD_SAFE_RULES = [
  { regex: /\bkilled it\b/gi, replace: () => 'crushed it', severity: 1 },
  { regex: /\binsane\b/gi, replace: () => 'wild', severity: 1 },
  { regex: /\bdestroy(ed|ing|s)?\b/gi, replace: (_, suffix = '') => `transform${suffix}`, severity: 2 },
  { regex: /\bdeadly\b/gi, replace: () => 'extreme', severity: 2 },
  { regex: /\blethal\b/gi, replace: () => 'intense', severity: 2 },
  { regex: /\bexplode(d|s)?\b/gi, replace: (_, suffix = '') => `erupt${suffix}`, severity: 1 },
  { regex: /\bexploding\b/gi, replace: () => 'erupting', severity: 1 },
  { regex: /\bkill(ed|ing|s)?\b/gi, replace: (_, suffix = '') => `eliminate${suffix}`, severity: 3 },
  { regex: /\bweapon(s)?\b/gi, replace: (_, suffix = '') => `tool${suffix}`, severity: 2 },
  { regex: /\battack(ed|ing|s)?\b/gi, replace: (_, suffix = '') => `target${suffix}`, severity: 2 },
];

const UNSUPPORTED_CLAIM_PATTERNS = [
  /\bguaranteed\s+(results|income|profit|cure|weight loss)\b/i,
  /\b100%\s+(effective|safe|cure|guaranteed|free money)\b/i,
  /\bmiracle\s+(cure|pill|drug|trick)\b/i,
  /\bmake\s*\$?[0-9,]+\s*(per day|a day|overnight|in 24 hours)\b/i,
  /\bcure(s)?\s+(cancer|diabetes|disease|illness)\b/i,
];

const FORBIDDEN_EVASION_FLAGS = ['colorScramble', 'clone_avatar', 'speedEvade', 'mirrorEvade'];

/**
 * Properly sanitizes text using callback replacers so capture groups never leak literal "$1".
 */
export function scanAndSanitizeScript(text) {
  if (!text || typeof text !== 'string') {
    return { riskScore: 0, riskCategory: 'SAFE', replacements: [], cleanText: '' };
  }

  let cleanText = text;
  const replacements = [];
  let severitySum = 0;

  for (const rule of AD_SAFE_RULES) {
    cleanText = cleanText.replace(rule.regex, (...args) => {
      const original = args[0];
      const replacement = rule.replace(...args);
      replacements.push({ original, replacement });
      severitySum += rule.severity;
      return replacement;
    });
  }

  // Reachable 0..10 scale (unlike v2 where HIGH_RISK was mathematically unreachable)
  const riskScore = Math.min(10, Number((severitySum * 0.9).toFixed(1)));
  const riskCategory = riskScore >= 6.0 ? 'HIGH_RISK' : riskScore >= 2.5 ? 'BORDERLINE' : 'SAFE';

  return { riskScore, riskCategory, replacements, cleanText };
}

/**
 * Full pre-flight audit for Long-Form Pillars & Short-Form Funnel Clips.
 */
export function auditContentPackage(pkg) {
  const issues = [];
  const warnings = [];
  const script = (pkg.script || '').trim();

  if (script.length < 80) {
    issues.push('Script is too short (<80 chars) to provide meaningful original value.');
  }

  // 1. Ad-safety & lexicon check
  const adSafety = scanAndSanitizeScript(script);
  if (adSafety.riskCategory === 'HIGH_RISK') {
    issues.push(`Ad-safety risk score ${adSafety.riskScore}/10 exceeds safe threshold.`);
  }

  // 2. Unsupported claims
  for (const pattern of UNSUPPORTED_CLAIM_PATTERNS) {
    const match = script.match(pattern);
    if (match) issues.push(`Unsupported claim flagged: "${match[0]}"`);
  }

  // 3. YouTube 2025-2026 Inauthentic & Reused Content originality gate
  if (pkg.sourceType === 'THIRD_PARTY_CLIP' && !pkg.hasOriginalCommentary) {
    issues.push(
      'Reused Content Violation: Third-party clips without substantive original commentary/analysis are ineligible for YouTube monetization.'
    );
  }

  const activeEvasion = FORBIDDEN_EVASION_FLAGS.filter((flag) => Boolean(pkg.renderFlags?.[flag]));
  if (activeEvasion.length > 0) {
    issues.push(`Forbidden Content ID evasion flags detected: ${activeEvasion.join(', ')}`);
  }

  // 4. FTC 16 CFR Part 255 Affiliate Disclosure check
  const hasCommercialLinks = Boolean(
    pkg.affiliateLink || /amzn\.to|amazon\.com|affiliate|sponsored/i.test(pkg.description || '')
  );
  if (hasCommercialLinks) {
    const hasDisclosure = /affiliate|commission|paid promotion|sponsored|as an amazon associate/i.test(
      `${pkg.description || ''} ${pkg.pinnedComment || ''}`
    );
    if (!hasDisclosure) {
      issues.push('Commercial/affiliate link present without explicit FTC disclosure.');
    }
  }

  // 5. Media rights provenance
  if (Array.isArray(pkg.mediaAssets)) {
    pkg.mediaAssets.forEach((asset, idx) => {
      if (!asset.license || asset.license === 'UNKNOWN' || asset.license === 'UNLICENSED') {
        issues.push(`Media asset #${idx + 1} lacks verified license (${asset.source || 'unknown'}).`);
      }
    });
  }

  // 6. YouTube Altered / Synthetic Media disclosure flag (videos.insert status.containsSyntheticMedia)
  const containsSyntheticMedia = Boolean(
    pkg.usesAiVoice || pkg.usesAiVideo || pkg.usesRealisticSyntheticVisuals
  );
  if (containsSyntheticMedia) {
    warnings.push('Synthetic media detected: status.containsSyntheticMedia will be set to true on upload.');
  }

  const originalityScore = Math.max(
    0,
    Math.min(
      100,
      100 -
        (pkg.sourceType === 'THIRD_PARTY_CLIP' ? (pkg.hasOriginalCommentary ? 15 : 65) : 0) -
        activeEvasion.length * 30 -
        Math.round(adSafety.riskScore * 2)
    )
  );

  return {
    passed: issues.length === 0,
    originalityScore,
    containsSyntheticMedia,
    adSafety,
    issues,
    warnings,
    requiresHumanReview: issues.length > 0 || hasCommercialLinks,
  };
}
