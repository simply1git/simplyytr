/**
 * SIMPLYYTR 3.0 — Hub-and-Spoke Content Planner
 * Strategy: Focus on Long-Form Pillars (8-20 min for watch hours, authority, high RPM)
 * and generate 3-5 derivative Short-Form Funnel Clips (30-55s) per pillar to capture
 * Shorts-feed discovery and funnel viewers directly to the full Long-Form video.
 */

const SHORT_ANGLES = [
  {
    angle: 'HOOK_TEASER',
    label: 'Curiosity Hook Teaser',
    durationSec: 38,
    ctaTemplate: (title) => `Watch the full breakdown "${title}" via the linked video below.`,
  },
  {
    angle: 'CONTRARIAN_TAKE',
    label: 'Contrarian Myth-Buster',
    durationSec: 44,
    ctaTemplate: (title) => `Most people miss step 3 — tap the related video for the full "${title}" deep dive.`,
  },
  {
    angle: 'KEY_STAT',
    label: 'Data Shock / Proof Point',
    durationSec: 35,
    ctaTemplate: (title) => `See all the benchmarks and full walkthrough in "${title}" (linked below).`,
  },
  {
    angle: 'STORY_PEAK',
    label: 'Mini Case Study Climax',
    durationSec: 48,
    ctaTemplate: (title) => `Full case study & step-by-step system is live now: "${title}".`,
  },
];

/**
 * Builds a structured Long-Form Pillar blueprint + 4 derivative Short-Form Funnel Clips.
 */
export function buildHubAndSpokePlan({
  channelId,
  topic,
  niche = 'General',
  hookStrategy = 'CURIOSITY_GAP',
  targetDurationMinutes = 12,
  shortCount = 4,
  affiliateLink = null,
}) {
  if (!topic || typeof topic !== 'string' || topic.trim().length < 4) {
    throw new Error('A descriptive topic (>= 4 chars) is required to build a Hub-and-Spoke plan.');
  }

  const cleanTopic = topic.trim();
  const totalSeconds = Math.max(480, Math.min(1800, Math.round(targetDurationMinutes * 60)));

  const chapters = [
    {
      section: 'COLD_OPEN_HOOK',
      timestampSec: 0,
      durationSec: 45,
      title: 'The Core Problem & Stakes',
      narration: `Why most approaches to ${cleanTopic} quietly fail—and the exact framework we tested to fix it.`,
      visualCue: 'High-contrast kinetic title card + proof chart reveal within first 5 seconds',
    },
    {
      section: 'CONTEXT_AND_MYTHS',
      timestampSec: 45,
      durationSec: Math.round(totalSeconds * 0.2),
      title: 'What Everyone Gets Wrong',
      narration: `Before building a reliable ${cleanTopic} system, let's strip away the three common myths costing people months of effort.`,
      visualCue: 'Split-screen comparison diagram + animated callouts',
    },
    {
      section: 'CORE_FRAMEWORK',
      timestampSec: 45 + Math.round(totalSeconds * 0.2),
      durationSec: Math.round(totalSeconds * 0.45),
      title: 'Step-by-Step Deep Dive Architecture',
      narration: `Here is the complete 3-part blueprint for ${cleanTopic}, including real metrics, edge cases, and practical trade-offs.`,
      visualCue: 'Clean annotated diagrams, live walkthrough visuals, pattern interrupt every 45s',
    },
    {
      section: 'PROOF_AND_BENCHMARKS',
      timestampSec: 45 + Math.round(totalSeconds * 0.65),
      durationSec: Math.round(totalSeconds * 0.2),
      title: 'Real-World Results & Benchmarks',
      narration: `Let's compare baseline performance against the optimized ${cleanTopic} pipeline using verified metrics.`,
      visualCue: 'Data visualization bar/line chart with key delta callout',
    },
    {
      section: 'ACTION_PLAN_CTA',
      timestampSec: 45 + Math.round(totalSeconds * 0.85),
      durationSec: Math.max(45, totalSeconds - (45 + Math.round(totalSeconds * 0.85))),
      title: 'Your Next 7-Day Action Plan',
      narration: `Start with step one today, and watch the next recommended deep dive on screen to connect the full system.`,
      visualCue: 'End-screen bridge card pointing to next playlist pillar',
    },
  ];

  const title = `${cleanTopic}: The Complete 2026 Breakdown`;
  const chapterTimestamps = chapters
    .map((c) => {
      const m = String(Math.floor(c.timestampSec / 60)).padStart(2, '0');
      const s = String(c.timestampSec % 60).padStart(2, '0');
      return `${m}:${s} ${c.title}`;
    })
    .join('\n');

  const disclosureBlock = affiliateLink
    ? `\n\nResources & Tools:\n${affiliateLink}\nDisclosure: Some links above are affiliate links; we may earn a small commission at no extra cost to you.`
    : '';

  const longFormPillar = {
    channelId,
    format: 'LONG_FORM',
    topic: cleanTopic,
    niche,
    hookStrategy,
    title,
    targetDurationSec: totalSeconds,
    chapters,
    description: `In this deep dive, we break down ${cleanTopic} from first principles with real benchmarks and a step-by-step framework.\n\nChapters:\n${chapterTimestamps}${disclosureBlock}`,
    tags: [cleanTopic, niche, 'deep dive', '2026 guide', 'explained'],
    containsSyntheticMedia: true,
    status: 'DRAFT',
  };

  // Generate 3-5 derivative Short-Form Funnel Clips
  const count = Math.max(1, Math.min(SHORT_ANGLES.length, shortCount));
  const shortFunnelClips = SHORT_ANGLES.slice(0, count).map((spec, idx) => {
    const sourceChapter = chapters[Math.min(idx, chapters.length - 1)];
    const startSec = sourceChapter.timestampSec;
    const endSec = startSec + spec.durationSec;

    return {
      channelId,
      clipIndex: idx + 1,
      format: 'SHORT_FUNNEL',
      angle: spec.angle,
      title: `${cleanTopic} — ${spec.label} #shorts`.slice(0, 98),
      script: `${sourceChapter.narration} ${spec.ctaTemplate(title)}`,
      startSec,
      endSec,
      durationSec: spec.durationSec,
      // Populated automatically once the Long-Form Pillar is published
      relatedVideoYoutubeId: null,
      pinnedCommentText: `${spec.ctaTemplate(title)}${
        affiliateLink ? ` | Affiliate resource (commission earned): ${affiliateLink}` : ''
      }`,
      telegramTeaser: `New breakdown live: ${cleanTopic}\n\nKey takeaway (${spec.label}): ${sourceChapter.narration}\n\nWatch the full ${targetDurationMinutes}-min deep dive on YouTube.`,
      containsSyntheticMedia: true,
      status: 'DRAFT',
    };
  });

  return {
    longFormPillar,
    shortFunnelClips,
    funnelMetricsTarget: {
      shortToLongClickThroughGoalPct: 4.5,
      longFormTargetApvPct: 48.0,
      midRollEligible: totalSeconds >= 480,
    },
  };
}
