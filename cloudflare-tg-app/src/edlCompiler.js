/**
 * SIMPLYYTR 5.2 — Zero-Dep Shot-by-Shot EDL Compiler
 *
 * Converts a short topic/title (and optional hook/body) into a structured
 * Edit Decision List (`edl.json`) for multi-shot rendering (12–14 beats for
 * 35–50s Shorts, 18–22 beats for Long-Form).
 *
 * Uses Gemini 2.5 Flash when GEMINI_API_KEY is configured, and falls back
 * cleanly to a deterministic multi-beat documentary blueprint so render workers
 * never receive a bare 1-word script.
 */

const SFX_BY_TYPE = {
  HOOK: 'BASS_DROP',
  ESCALATION: 'WHOOSH',
  STAT_REVEAL: 'STAT_TICK',
  TWIST_BUILD: 'WHOOSH',
  CLIMAX: 'REVEAL_HIT',
  LOOP_OUTRO: 'WHOOSH',
};

function sanitizeShot(raw = {}, idx = 0, fallbackTopic = 'Topic') {
  const type = String(raw.type || (idx === 0 ? 'HOOK' : 'ESCALATION')).toUpperCase();
  const narration = String(raw.narration || raw.text || '').trim();
  const onScreenText = String(raw.onScreenText || raw.caption || narration.split(/\s+/).slice(0, 4).join(' '))
    .trim()
    .toUpperCase()
    .slice(0, 36);
  const visualQuery = String(raw.visualQuery || `${fallbackTopic} documentary`).trim().slice(0, 80);
  const durationSec = Math.min(4.8, Math.max(2.0, Number(raw.durationSec || 3.2)));
  const sfxCue = SFX_BY_TYPE[type] || String(raw.sfxCue || 'WHOOSH').toUpperCase();
  const motion = ['zoom_in', 'pan_right', 'zoom_out', 'pan_left'][idx % 4];
  return { index: idx, type, durationSec, narration, onScreenText, visualQuery, sfxCue, motion };
}

function buildDeterministicEdl({ title, hook, body, loopBridge, format }) {
  const topic = String(title || 'Untold Engineering Mystery').trim();
  const isLong = format === '16:9';
  const openHook = (hook || '').trim() || `Most people walk right past ${topic} without realizing what is actually hidden inside.`;
  const cleanBody = (body || '').trim();
  const bridge = (loopBridge || '').trim() || `And that is the real reason why`;

  const sentences = cleanBody
    ? cleanBody.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 6)
    : [];

  const templateBeats = sentences.length >= 6
    ? sentences.slice(0, isLong ? 16 : 10).map((s, i) => ({
        type: i === 0 ? 'HOOK' : i === sentences.length - 1 ? 'CLIMAX' : i % 3 === 0 ? 'STAT_REVEAL' : 'ESCALATION',
        durationSec: 3.4,
        narration: s,
        visualQuery: `${topic} ${s.split(/\s+/).slice(0, 3).join(' ')}`,
      }))
    : [
        { type: 'HOOK', durationSec: 3.2, narration: openHook, visualQuery: `${topic} wide aerial view` },
        { type: 'ESCALATION', durationSec: 3.4, narration: `At first glance, ${topic} looks completely ordinary from the outside.`, visualQuery: `${topic} exterior architecture` },
        { type: 'STAT_REVEAL', durationSec: 3.5, narration: `Look closer and you discover an engineering design built for extreme scale and precision.`, visualQuery: `${topic} engineering blueprint` },
        { type: 'ESCALATION', durationSec: 3.4, narration: `Every single layer was engineered to solve one problem almost nobody talks about.`, visualQuery: `${topic} interior detail` },
        { type: 'TWIST_BUILD', durationSec: 3.3, narration: `Historians and engineers spent decades studying how it kept working under relentless pressure.`, visualQuery: `${topic} historical archive` },
        { type: 'STAT_REVEAL', durationSec: 3.5, narration: `Behind the scenes, strict protocols and heavy steel barriers protect what lies inside.`, visualQuery: `heavy steel door vault architecture` },
        { type: 'ESCALATION', durationSec: 3.4, narration: `Tiny structural choices determine whether systems survive for a decade or a century.`, visualQuery: `structural steel construction macro` },
        { type: 'TWIST_BUILD', durationSec: 3.3, narration: `And here is the part that surprises even experts seeing it for the first time.`, visualQuery: `${topic} dramatic lighting` },
        { type: 'CLIMAX', durationSec: 3.6, narration: `The true secret behind ${topic} was never what the public was told on day one.`, visualQuery: `${topic} night skyline cinematic` },
        { type: 'LOOP_OUTRO', durationSec: 2.8, narration: `${bridge} ${topic.toLowerCase()} still holds our attention today.`, visualQuery: `${topic} aerial establishing shot` },
      ];

  const shots = templateBeats.map((b, i) => sanitizeShot(b, i, topic));
  const totalSec = Number(shots.reduce((s, sh) => s + sh.durationSec, 0).toFixed(1));
  const fullNarration = shots.map((s) => s.narration).join(' ');

  return {
    version: '1.0',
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

export async function compileJobEdl({
  title,
  hook = '',
  body = '',
  loopBridge = '',
  format = '9:16',
  apiKey = '',
  model = 'gemini-2.5-flash',
  fetchImpl = fetch,
}) {
  const topic = String(title || '').trim();
  const isLong = format === '16:9';
  const targetShots = isLong ? 14 : 11;

  let compilerError = '';

  if (apiKey && String(apiKey).trim() && topic.length >= 3) {
    const prompt = [
      `You are a top 1% YouTube documentary & Shorts retention director.`,
      `Create a tight, factually cautious, ORIGINAL ${isLong ? 'long-form intro/segment (60-90s)' : 'YouTube Short (35-48s)'} script and shot-by-shot Edit Decision List for: "${topic}".`,
      hook ? `Opening hook hint: "${hook}"` : '',
      body ? `Context notes: "${body.slice(0, 800)}"` : '',
      `Rules:`,
      `- Exactly ${targetShots} shots. Each shot narration is 1 crisp spoken sentence (8-16 words).`,
      `- Shot 0 MUST be type "HOOK" with zero intro fluff ("Hey guys", "Welcome").`,
      `- Last shot MUST be type "LOOP_OUTRO" bridging naturally back into the opening hook.`,
      `- Every shot needs a DISTINCT, concrete, photographable English "visualQuery" (2-5 words, NO abstract metaphors) suitable for Pexels/Wikimedia image or video search.`,
      `- Do NOT invent unverifiable exact statistics unless provided in context notes.`,
      `- Return ONLY raw JSON with keys: title, description, tags (array of 8 strings), hashtags (array of 5 strings starting with #), shots (array of {type, durationSec, narration, onScreenText, visualQuery}).`,
      `- Allowed types: HOOK, ESCALATION, STAT_REVEAL, TWIST_BUILD, CLIMAX, LOOP_OUTRO.`,
    ]
      .filter(Boolean)
      .join('\n');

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
        if (parsed && Array.isArray(parsed.shots) && parsed.shots.length >= 8) {
          const shots = parsed.shots.slice(0, isLong ? 20 : 15).map((s, i) => sanitizeShot(s, i, topic));
          const fullNarration = shots.map((s) => s.narration).join(' ');
          const candidate = {
            version: '1.0',
            compiler: 'GEMINI_2_5_FLASH',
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
          if (validateEdl(candidate).valid) return candidate;
          compilerError = 'GEMINI_EDL_VALIDATION_FAILED';
        } else {
          compilerError = 'GEMINI_INVALID_JSON_SHOTS';
        }
      } else {
        compilerError = `GEMINI_HTTP_${res.status}`;
      }
    } catch (err) {
      compilerError = `GEMINI_FETCH_${String(err?.name || 'ERROR').slice(0, 32)}`;
      // Fall through cleanly to deterministic multi-beat EDL
    }
  }

  const fb = buildDeterministicEdl({ title: topic, hook, body, loopBridge, format });
  return compilerError ? { ...fb, compilerError } : fb;
}
