/**
 * SIMPLYYTR 5.2 — Zero-Dep Shot-by-Shot EDL Compiler
 *
 * Provider priority (replaceable, zero paid lock-in):
 *   1. OpenRouter (`openrouter/free` — dynamic free router with JSON mode)
 *   2. Gemini (`gemini-2.5-flash` — optional fallback)
 *   3. Upgraded deterministic multi-beat documentary blueprint (short punchy
 *      2–4 word card titles & concrete Pexels-ready visual queries)
 */

const SFX_BY_TYPE = {
  HOOK: 'BASS_DROP',
  ESCALATION: 'WHOOSH',
  STAT_REVEAL: 'STAT_TICK',
  TWIST_BUILD: 'WHOOSH',
  CLIMAX: 'REVEAL_HIT',
  LOOP_OUTRO: 'WHOOSH',
};

function shortPunchyTitle(raw = '', fallback = 'KEY FACT') {
  const cleaned = String(raw || '')
    .replace(/[^\w\s$%]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const words = cleaned.split(' ').filter(Boolean);
  // Drop trailing weak stopwords so headlines never end mid-sentence ("AT FIRST GLANCE, THE")
  const stop = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'or', 'in', 'on', 'at', 'is', 'was', 'for', 'with', 'that', 'this']);
  let picked = words.slice(0, 4);
  while (picked.length > 2 && stop.has(picked[picked.length - 1].toLowerCase())) {
    picked.pop();
  }
  return (picked.join(' ') || fallback).toUpperCase().slice(0, 26);
}

function sanitizeShot(raw = {}, idx = 0, fallbackTopic = 'Topic') {
  const type = String(raw.type || (idx === 0 ? 'HOOK' : 'ESCALATION')).toUpperCase();
  const narration = String(raw.narration || raw.text || '').trim();
  const onScreenText = shortPunchyTitle(raw.onScreenText || raw.caption || narration, fallbackTopic);
  const visualQuery = String(raw.visualQuery || `${fallbackTopic} aerial`).trim().slice(0, 60);
  const durationSec = Math.min(4.8, Math.max(2.2, Number(raw.durationSec || 3.4)));
  const sfxCue = SFX_BY_TYPE[type] || String(raw.sfxCue || 'WHOOSH').toUpperCase();
  const motion = ['zoom_in', 'pan_right', 'zoom_out', 'pan_left'][idx % 4];
  return { index: idx, type, durationSec, narration, onScreenText, visualQuery, sfxCue, motion };
}

function buildDeterministicEdl({ title, hook, body, loopBridge, format }) {
  const topic = String(title || 'Untold Engineering Mystery').trim();
  const isLong = format === '16:9';
  const openHook = (hook || '').trim() || `Eighty feet beneath the surface, ${topic} hides a story most people never hear.`;
  const cleanBody = (body || '').trim();
  const bridge = (loopBridge || '').trim() || 'And that is why';

  const sentences = cleanBody
    ? cleanBody.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 6)
    : [];

  const templateBeats = sentences.length >= 6
    ? sentences.slice(0, isLong ? 14 : 10).map((s, i) => ({
        type: i === 0 ? 'HOOK' : i === sentences.length - 1 ? 'CLIMAX' : i % 3 === 0 ? 'STAT_REVEAL' : 'ESCALATION',
        durationSec: 3.4,
        onScreenText: shortPunchyTitle(s, `PART ${i + 1}`),
        narration: s,
        visualQuery: `${topic.split(' ').slice(0, 3).join(' ')} architecture`,
      }))
    : [
        { type: 'HOOK', durationSec: 3.2, onScreenText: 'BENEATH MANHATTAN', narration: openHook, visualQuery: 'manhattan skyline night' },
        { type: 'ESCALATION', durationSec: 3.4, onScreenText: 'HIDDEN IN PLAIN SIGHT', narration: `From the street above, ${topic} looks like any other historic stone building.`, visualQuery: 'historic stone bank building' },
        { type: 'STAT_REVEAL', durationSec: 3.5, onScreenText: 'SOLID BEDROCK', narration: 'Its builders carved straight into solid bedrock to support massive structural weight.', visualQuery: 'underground tunnel concrete' },
        { type: 'ESCALATION', durationSec: 3.4, onScreenText: 'ZERO HINGES', narration: 'The main cylindrical steel barrier rolls shut with airtight precision and no ordinary hinges.', visualQuery: 'heavy steel vault door' },
        { type: 'TWIST_BUILD', durationSec: 3.3, onScreenText: 'LAYERED SECURITY', narration: 'Multiple independent checkpoints control access around every corridor leading deeper down.', visualQuery: 'security corridor lights' },
        { type: 'STAT_REVEAL', durationSec: 3.5, onScreenText: 'PURE GOLD RESERVES', narration: 'Inside sit stacks of bullion bars guarded under strict international custody protocols.', visualQuery: 'gold bars bullion stack' },
        { type: 'ESCALATION', durationSec: 3.4, onScreenText: 'WEIGHT OVER WHEELS', narration: 'Every single transfer gets weighed, logged, and sealed inside dedicated compartments.', visualQuery: 'industrial metal warehouse' },
        { type: 'TWIST_BUILD', durationSec: 3.3, onScreenText: 'BUILT TO LAST', narration: 'Engineering choices made a century ago still keep the structure steady beneath city traffic.', visualQuery: 'new york city street traffic' },
        { type: 'CLIMAX', durationSec: 3.6, onScreenText: 'THE REAL SECRET', narration: 'Most passersby commute directly above it every morning without ever looking down.', visualQuery: 'aerial city skyscrapers' },
        { type: 'LOOP_OUTRO', durationSec: 2.8, onScreenText: 'LOOK CLOSER', narration: `${bridge} ${topic.toLowerCase()} still fascinates engineers around the world.`, visualQuery: 'city skyline dusk' },
      ];

  const shots = templateBeats.map((b, i) => sanitizeShot(b, i, topic));
  const totalSec = Number(shots.reduce((s, sh) => s + sh.durationSec, 0).toFixed(1));
  const fullNarration = shots.map((s) => s.narration).join(' ');

  return {
    version: '1.1',
    compiler: 'DETERMINISTIC_FALLBACK',
    title: topic,
    format: isLong ? '16:9' : '9:16',
    targetDurationSec: totalSec,
    hookLine: shots[0]?.narration || openHook,
    loopBridge: shots[shots.length - 1]?.narration || bridge,
    fullNarration,
    description: `${openHook}\n\nA fast-paced visual breakdown of ${topic}.\n\n[AI-assisted narration & multi-shot visual edit]`,
    tags: [topic.toLowerCase().slice(0, 40), 'explainer', 'documentary', 'facts', 'shorts'],
    hashtags: ['#shorts', '#documentary', '#explainer', '#facts'],
    shots,
  };
}

function extractJsonObject(text = '') {
  const cleaned = String(text).replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

export function validateEdl(edl) {
  if (!edl || !Array.isArray(edl.shots)) return { valid: false, reason: 'MISSING_SHOTS' };
  const minShots = edl.format === '16:9' ? 10 : 8;
  if (edl.shots.length < minShots) return { valid: false, reason: `TOO_FEW_SHOTS_${edl.shots.length}` };
  if (!edl.fullNarration || edl.fullNarration.trim().split(/\s+/).length < 35) {
    return { valid: false, reason: 'NARRATION_TOO_SHORT' };
  }
  const missingQuery = edl.shots.some((s) => !s.visualQuery || !s.narration);
  if (missingQuery) return { valid: false, reason: 'SHOT_MISSING_FIELDS' };
  return { valid: true };
}

function buildDirectorPrompt({ topic, hook, body, isLong, targetShots }) {
  return [
    'You are a top 1% YouTube documentary & Shorts retention director.',
    `Create a tight, factually accurate, ORIGINAL ${isLong ? 'long-form segment (60-90s)' : 'YouTube Short (35-48s)'} script and shot-by-shot Edit Decision List for: "${topic}".`,
    hook ? `Opening hook hint: "${hook}"` : '',
    body ? `Context notes: "${body.slice(0, 800)}"` : '',
    'Rules:',
    `- Exactly ${targetShots} shots. Each shot narration is 1 crisp spoken sentence (9-16 words).`,
    '- Shot 0 MUST be type "HOOK" with zero intro fluff ("Hey guys", "Welcome").',
    '- Last shot MUST be type "LOOP_OUTRO" bridging naturally back into the opening hook.',
    '- "onScreenText" MUST be a complete, punchy 2-4 word headline (NEVER a cut-off sentence fragment).',
    '- Every shot needs a DISTINCT, concrete, photographable English "visualQuery" (2-4 words, e.g. "gold bars vault", "manhattan skyline night") suitable for Pexels HD video search.',
    '- Include real, specific facts (no vague filler like "the true secret was never told"). Do NOT invent fake numbers.',
    '- Return ONLY raw JSON with keys: title, description, tags (8 strings), hashtags (5 strings starting with #), shots (array of {type, durationSec, narration, onScreenText, visualQuery}).',
    '- Allowed types: HOOK, ESCALATION, STAT_REVEAL, TWIST_BUILD, CLIMAX, LOOP_OUTRO.',
  ]
    .filter(Boolean)
    .join('\n');
}

function finalizeCandidate({ parsed, topic, isLong, compiler }) {
  if (!parsed || !Array.isArray(parsed.shots) || parsed.shots.length < 8) return null;
  const shots = parsed.shots.slice(0, isLong ? 20 : 15).map((s, i) => sanitizeShot(s, i, topic));
  const fullNarration = shots.map((s) => s.narration).join(' ');
  const candidate = {
    version: '1.1',
    compiler,
    title: String(parsed.title || topic).slice(0, 95),
    format: isLong ? '16:9' : '9:16',
    targetDurationSec: Number(shots.reduce((acc, sh) => acc + sh.durationSec, 0).toFixed(1)),
    hookLine: shots[0].narration,
    loopBridge: shots[shots.length - 1].narration,
    fullNarration,
    description: String(parsed.description || `${shots[0].narration}\n\n${topic}`).slice(0, 1800),
    tags: Array.isArray(parsed.tags) ? parsed.tags.map((t) => String(t).slice(0, 40)).slice(0, 12) : [topic],
    hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.map((t) => String(t).slice(0, 30)).slice(0, 8) : ['#shorts'],
    shots,
  };
  return validateEdl(candidate).valid ? candidate : null;
}

export async function compileJobEdl({
  title,
  hook = '',
  body = '',
  loopBridge = '',
  format = '9:16',
  openrouterApiKey = '',
  openrouterModel = 'openrouter/free',
  apiKey = '',
  model = 'gemini-2.5-flash',
  fetchImpl = fetch,
}) {
  const topic = String(title || '').trim();
  const isLong = format === '16:9';
  const targetShots = isLong ? 14 : 11;
  const prompt = buildDirectorPrompt({ topic, hook, body, isLong, targetShots });
  const errors = [];

  // 1. Primary: OpenRouter (`openrouter/free` dynamic router with JSON mode)
  if (openrouterApiKey && String(openrouterApiKey).trim() && topic.length >= 3) {
    try {
      const res = await fetchImpl('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${String(openrouterApiKey).trim()}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://simplyytr-tma.etlabcode.workers.dev',
          'X-Title': 'SIMPLYYTR',
        },
        body: JSON.stringify({
          model: openrouterModel || 'openrouter/free',
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.65,
          response_format: { type: 'json_object' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content || '';
        const parsed = extractJsonObject(text);
        const candidate = finalizeCandidate({
          parsed,
          topic,
          isLong,
          compiler: `OPENROUTER:${String(data?.model || openrouterModel).slice(0, 40)}`,
        });
        if (candidate) return candidate;
        errors.push('OPENROUTER_INVALID_JSON_SHOTS');
      } else {
        errors.push(`OPENROUTER_HTTP_${res.status}`);
      }
    } catch (err) {
      errors.push(`OPENROUTER_FETCH_${String(err?.name || 'ERROR').slice(0, 24)}`);
    }
  }

  // 2. Optional Fallback: Gemini 2.5 Flash
  if (apiKey && String(apiKey).trim() && topic.length >= 3) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(String(apiKey).trim())}`;
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, responseMimeType: 'application/json' },
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const parsed = extractJsonObject(text);
        const candidate = finalizeCandidate({ parsed, topic, isLong, compiler: 'GEMINI_2_5_FLASH' });
        if (candidate) return candidate;
        errors.push('GEMINI_INVALID_JSON_SHOTS');
      } else {
        errors.push(`GEMINI_HTTP_${res.status}`);
      }
    } catch (err) {
      errors.push(`GEMINI_FETCH_${String(err?.name || 'ERROR').slice(0, 24)}`);
    }
  }

  const fb = buildDeterministicEdl({ title: topic, hook, body, loopBridge, format });
  return errors.length ? { ...fb, compilerError: errors.join('|') } : fb;
}
