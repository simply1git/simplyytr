/**
 * SIMPLYYTR 3.5 — Gemini 2.5 Live Research, Outlier Scout & 3-Pass Retention Scriptwriter
 *
 * Uses configurable model registry (default: gemini-2.5-flash / gemini-2.5-pro) via official
 * Google Generative Language REST API with strict JSON schema output — zero deprecated/hallucinated model IDs.
 */

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export function resolveModels() {
  return {
    fast: (process.env.LLM_FAST_MODEL || 'gemini-2.5-flash').trim(),
    reasoning: (process.env.LLM_REASONING_MODEL || 'gemini-2.5-pro').trim(),
  };
}

/**
 * Calls Gemini 2.5 REST API with structured JSON output.
 */
export async function callGeminiJson({
  prompt,
  systemInstruction,
  tier = 'fast',
  apiKey = process.env.GEMINI_API_KEY,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }
  const models = resolveModels();
  const model = tier === 'reasoning' ? models.reasoning : models.fast;
  const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: systemInstruction ? { parts: [{ text: systemInstruction }] } : undefined,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.4,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API (${model}) failed (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini API returned empty candidate text');
  return JSON.parse(text);
}

/**
 * Scores candidate videos to detect true YouTube Breakout Outliers:
 *  - outlierMultiplier = views / channelMedianViews (>= 3.0x = strong breakout signal)
 *  - velocityPerHour = views / max(1, ageHours)
 */
export function detectOutlierTopics(candidates = []) {
  return candidates
    .map((c) => {
      const median = Math.max(1, Number(c.channelMedianViews || 1000));
      const views = Math.max(0, Number(c.views || 0));
      const ageHours = Math.max(1, Number(c.ageHours || 24));
      const outlierMultiplier = Number((views / median).toFixed(2));
      const velocityPerHour = Math.round(views / ageHours);
      const isBreakout = outlierMultiplier >= 3.0 && velocityPerHour >= 250;
      const priorityScore = Number(
        Math.min(100, outlierMultiplier * 14 + Math.log10(velocityPerHour + 1) * 16).toFixed(1)
      );
      return {
        ...c,
        outlierMultiplier,
        velocityPerHour,
        isBreakout,
        priorityScore,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);
}

/**
 * 3-Pass High-Retention Long-Form Script Engine:
 *  Pass 1 (Research & Gap Outline) -> Pass 2 (Full Script + Pattern Interrupts) -> Pass 3 (Retention Editor)
 * Falls back cleanly to deterministic structured outline when GEMINI_API_KEY is unset (offline/test mode).
 */
export async function generateThreePassLongFormScript({
  topic,
  niche,
  targetMinutes = 12,
  hookStrategy = 'CURIOSITY_GAP',
  apiKey = process.env.GEMINI_API_KEY,
  fetchImpl = fetch,
}) {
  if (!apiKey) {
    return {
      mode: 'OFFLINE_STRUCTURED_DRAFT',
      modelUsed: null,
      topic,
      hookStrategy,
      coldOpen30s: `Most people get ${topic} completely backwards. In the next ${targetMinutes} minutes, you'll see the real numbers, the hidden bottleneck, and the exact system that works in 2026.`,
      sections: [
        { heading: 'The Hidden Bottleneck', durationSec: 150, patternInterrupt: 'Animated benchmark delta chart at 01:15' },
        { heading: 'Step-by-Step Architecture', durationSec: 320, patternInterrupt: 'Live diagram zoom every 45s' },
        { heading: 'Real-World Proof & Trade-Offs', durationSec: 180, patternInterrupt: 'Side-by-side comparison table' },
        { heading: '7-Day Action Plan', durationSec: 70, patternInterrupt: 'End-screen bridge to next pillar' },
      ],
      retentionChecklist: {
        hookUnder5s: true,
        patternInterruptIntervalSec: 45,
        midRollEligible: targetMinutes >= 8,
      },
    };
  }

  const prompt = [
    `Create a ${targetMinutes}-minute original YouTube long-form script package for niche "${niche}" on topic "${topic}".`,
    `Hook strategy: ${hookStrategy}.`,
    `Return strict JSON with keys: coldOpen30s (string), sections (array of {heading, durationSec, narration, visualCue, patternInterrupt}), keyTakeaways (string[]), and titleCandidates (3 strings <= 65 chars).`,
    `Pass 1: Ground every claim cleanly. Pass 2: Add a visual pattern interrupt every 45 seconds. Pass 3: Cut all fluff from the first 30 seconds.`,
  ].join('\n');

  const result = await callGeminiJson({
    prompt,
    systemInstruction:
      'You are an elite YouTube retention strategist and long-form documentary scriptwriter. Output valid JSON only.',
    tier: 'reasoning',
    apiKey,
    fetchImpl,
  });

  return {
    mode: 'LIVE_GEMINI_3PASS',
    modelUsed: resolveModels().reasoning,
    topic,
    hookStrategy,
    ...result,
  };
}

/**
 * Generates a ready-to-copy YouTube Studio Export Pack for Autonomous Internal Channels
 * so the operator can copy-paste directly into YouTube Studio without needing OAuth connected yet.
 */
export function buildCopyToYouTubeExportPack({ channel, pillar, shortClips = [], thumbnails = [] }) {
  const tagsCsv = (pillar.tags || []).join(', ');
  return {
    channelSetupCopy: {
      channelName: channel.name,
      handle: channel.handle,
      channelDescription: channel.seoDescription,
      brandPalette: channel.brandKit?.palette || {},
      avatarPrompt: channel.brandKit?.avatarPrompt || '',
    },
    longFormUploadPack: {
      title: pillar.title,
      description: pillar.description,
      tagsCsv,
      containsSyntheticMediaCheckbox: Boolean(pillar.containsSyntheticMedia),
      madeForKids: false,
      category: 'Science & Technology / Education',
      videoFile: pillar.videoUrl || 'Pending render',
      thumbnailTestAndCompareVariants: thumbnails.map((t) => ({
        variant: t.variantKey,
        overlayText: t.overlayText,
        imagePrompt: t.imagePrompt,
        legibilityScore: t.legibilityScore,
      })),
    },
    shortFunnelUploadPacks: shortClips.map((s) => ({
      clipIndex: s.clipIndex,
      angle: s.angle,
      title: s.title,
      pinnedComment: s.pinnedCommentText,
      relatedVideoInstruction: `In YouTube Studio -> Shorts Details -> Related Video, select "${pillar.title}".`,
      telegramCrossPostText: s.telegramTeaser,
      videoFile: s.videoUrl || 'Pending render',
    })),
  };
}
