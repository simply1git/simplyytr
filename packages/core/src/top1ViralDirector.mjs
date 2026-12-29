/**
 * SIMPLYYTR 4.5 — Top 1% Addictive Retention Director & Shot Router
 *
 * Enforces the exact engineering rules behind 10M+ view YouTube channels (Fern, Zack D. Films,
 * Johnny Harris, MagnatesMedia):
 *  1. 1.5-Second Visual+Audio Hook (in-media-res motion, zero slow intros)
 *  2. 2.5–3.5s Max Visual Shot Duration (pattern interrupt every ~3s)
 *  3. Seamless Infinite Loop Ending (for Shorts APV > 100%)
 *  4. Frame-Accurate SFX Beat Sheet (BASS_DROP, WHOOSH, RISER, STAT_TICK, REVEAL_HIT)
 *  5. Hybrid Cost-Optimal Visual Router: Veo 3 AI Motion Video for Hero/Hook/Climax shots,
 *     Remotion Motion Graphics for data/maps, and Licensed B-Roll for mid-beats.
 */

const SFX_MAP = {
  HOOK: 'BASS_DROP',
  ESCALATION: 'WHOOSH',
  STAT_REVEAL: 'STAT_TICK',
  TWIST_BUILD: 'RISER',
  CLIMAX: 'REVEAL_HIT',
  LOOP_OUTRO: 'WHOOSH',
};

/**
 * Compiles a high-retention micro-cut storyboard (2.5-3.5s per shot) with SFX cues
 * and hybrid visual routing (VEO_MOTION vs REMOTION_DATA vs BROLL_CLIP).
 */
export function buildTop1ViralStoryboard({
  topic,
  hookLine,
  beats = [],
  loopBridgeLine,
  aspectRatio = '9:16',
  maxShotSec = 3.2,
}) {
  if (!topic || !hookLine) {
    throw new Error('topic and hookLine are required for Top 1% storyboard generation.');
  }

  const normalizedBeats =
    beats.length > 0
      ? beats
      : [
          { type: 'HOOK', durationSec: 2.8, text: hookLine, visualPrompt: `Dramatic opening motion shot of ${topic}, dynamic camera push-in, cinematic 35mm` },
          { type: 'ESCALATION', durationSec: 3.0, text: 'No key. No hinge.', visualPrompt: `Macro mechanical detail shot for ${topic}, dramatic volumetric lighting` },
          { type: 'STAT_REVEAL', durationSec: 3.0, text: 'Over 6,000 metric tons.', visualPrompt: `Animated high-contrast data counter and 3D diagram for ${topic}` },
          { type: 'TWIST_BUILD', durationSec: 3.0, text: 'And the wildest part?', visualPrompt: `Suspenseful tracking shot building tension inside ${topic}` },
          { type: 'CLIMAX', durationSec: 3.2, text: 'Not a single ounce belongs to them.', visualPrompt: `Hero reveal motion shot of ${topic}, dramatic rim light` },
          { type: 'LOOP_OUTRO', durationSec: 2.6, text: loopBridgeLine || 'And that is why...', visualPrompt: `Seamless match-cut motion transitioning back to opening frame of ${topic}` },
        ];

  let cursorSec = 0;
  const shots = [];
  const sfxCueSheet = [];

  normalizedBeats.forEach((beat, idx) => {
    // Enforce hard retention ceiling: split any beat longer than maxShotSec into micro-cuts
    const rawDur = Math.max(1.5, Number(beat.durationSec || 3.0));
    const subCuts = Math.max(1, Math.ceil(rawDur / maxShotSec));
    const subDur = Number((rawDur / subCuts).toFixed(2));

    for (let s = 0; s < subCuts; s++) {
      const startSec = Number(cursorSec.toFixed(2));
      const endSec = Number((cursorSec + subDur).toFixed(2));
      const isHero = beat.type === 'HOOK' || beat.type === 'CLIMAX' || idx === 0;
      const visualEngine = isHero
        ? 'VEO_3_MOTION_VIDEO'
        : beat.type === 'STAT_REVEAL'
        ? 'REMOTION_MOTION_GRAPHICS'
        : 'LICENSED_BROLL_PLUS_ZOOM';

      shots.push({
        shotIndex: shots.length + 1,
        beatType: beat.type,
        startSec,
        endSec,
        durationSec: subDur,
        aspectRatio,
        visualEngine,
        captionText: s === 0 ? beat.text : '',
        visualPrompt: beat.visualPrompt,
        cameraMotion: isHero ? 'NATIVE_AI_MOTION' : s % 2 === 0 ? 'PUNCH_IN_1.08X' : 'PAN_DRIFT',
      });

      sfxCueSheet.push({
        atSec: startSec,
        sfxType: SFX_MAP[beat.type] || 'WHOOSH',
        gainDb: beat.type === 'HOOK' || beat.type === 'CLIMAX' ? -6 : -12,
      });

      cursorSec += subDur;
    }
  });

  const avgShotSec = Number((cursorSec / Math.max(1, shots.length)).toFixed(2));
  const hasSeamlessLoop = Boolean(loopBridgeLine && loopBridgeLine.trim().length >= 6);
  const heroMotionShots = shots.filter((s) => s.visualEngine === 'VEO_3_MOTION_VIDEO').length;

  // Retention Engineering Score (0-100)
  const retentionScore = Math.min(
    100,
    Math.round(
      (avgShotSec <= 3.3 ? 35 : 15) +
        (heroMotionShots >= 2 ? 25 : 10) +
        (sfxCueSheet.length >= shots.length ? 20 : 10) +
        (hasSeamlessLoop ? 20 : 5)
    )
  );

  return {
    topic,
    aspectRatio,
    totalDurationSec: Number(cursorSec.toFixed(2)),
    shotCount: shots.length,
    avgShotSec,
    heroMotionShots,
    hasSeamlessLoop,
    retentionScore,
    shots,
    sfxCueSheet,
  };
}
