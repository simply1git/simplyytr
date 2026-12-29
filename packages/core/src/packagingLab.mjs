/**
 * SIMPLYYTR 3.5 — Packaging & 3-Variant Thumbnail A/B Lab
 *
 * Generates 3 psychologically distinct thumbnail concepts formatted for YouTube's
 * native "Test & Compare" A/B testing, validates mobile legibility (<= 3 words,
 * high contrast, uncluttered focal point), and scores title hooks.
 */

const VARIANT_BLUEPRINTS = [
  {
    variantKey: 'A_CURIOSITY_GAP',
    angle: 'Curiosity Gap / Open Loop',
    makeText: (keyword) => `STOP ${keyword.toUpperCase()}`.slice(0, 18),
    composition: 'Dramatic close-up focal object on right, bold 2-word warning text on left, dark obsidian backdrop with electric cyan rim light, 16:9 ultra-sharp',
  },
  {
    variantKey: 'B_CONTRAST',
    angle: 'Before vs. After Transformation',
    makeText: () => '10X FASTER',
    composition: 'Clean vertical split screen: dull cluttered red-tinted left side ("OLD") vs sleek glowing emerald right side ("NEW"), big arrow, zero clutter, 16:9',
  },
  {
    variantKey: 'C_AUTHORITY_DATA',
    angle: 'Authority / Hard Data Proof',
    makeText: () => '94% FAIL',
    composition: 'Minimalist studio lighting, glowing upward/downward benchmark graph behind crisp focal subject, bold high-contrast amber stat badge, 16:9',
  },
];

/**
 * Validates thumbnail text for mobile-screen legibility (YouTube mobile feed = ~168px wide).
 */
export function scoreThumbnailLegibility(overlayText) {
  const words = String(overlayText || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let score = 100;
  const issues = [];

  if (words.length === 0) {
    score -= 20;
    issues.push('No anchor text (pure visual must be instantly self-explanatory).');
  } else if (words.length > 3) {
    score -= (words.length - 3) * 18;
    issues.push(`Too many words (${words.length}); keep <= 3 words for mobile readability.`);
  }
  if (String(overlayText || '').length > 20) {
    score -= 15;
    issues.push('Text exceeds 20 characters; risk of shrinking below mobile legibility.');
  }

  return {
    wordCount: words.length,
    legibilityScore: Math.max(0, Math.min(100, score)),
    passed: score >= 75,
    issues,
  };
}

/**
 * Generates 3 Test & Compare thumbnail variants + title hook scores for a Long-Form Pillar.
 */
export function generatePackagingSuite({ topic, title, palette = { bg: '#0B0F19', accent: '#38BDF8' } }) {
  const primaryWord =
    String(topic || 'THIS')
      .replace(/[^a-zA-Z0-9\s]/g, '')
      .trim()
      .split(/\s+/)[0] || 'THIS';

  const thumbnails = VARIANT_BLUEPRINTS.map((bp) => {
    const overlayText = bp.makeText(primaryWord);
    const legibility = scoreThumbnailLegibility(overlayText);
    return {
      variantKey: bp.variantKey,
      angle: bp.angle,
      overlayText,
      imagePrompt: `${bp.composition}. Subject: ${topic}. Palette: ${palette.bg} background with ${palette.accent} accent. No tiny text, no watermarks.`,
      legibilityScore: legibility.legibilityScore,
      legibilityPassed: legibility.passed,
    };
  });

  const cleanTitle = String(title || topic || '').trim();
  const titleLength = cleanTitle.length;
  const titleScore = Math.max(
    0,
    Math.min(
      100,
      70 +
        (titleLength >= 30 && titleLength <= 62 ? 15 : -10) +
        (/\d/.test(cleanTitle) ? 10 : 0) +
        (/how|why|complete|real|truth|system/i.test(cleanTitle) ? 5 : 0)
    )
  );

  return {
    title: cleanTitle,
    titleScore,
    titleLength,
    testAndCompareReady: thumbnails.every((t) => t.legibilityPassed),
    thumbnails,
  };
}
