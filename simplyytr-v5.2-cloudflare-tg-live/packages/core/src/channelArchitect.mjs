/**
 * SIMPLYYTR 3.0 — Autonomous Channel Architect & Assisted Provisioning Engine
 *
 * Platform Reality:
 * YouTube does NOT offer a public API to programmatically create Google Accounts or YouTube Channels
 * (automating account creation violates Google ToS and triggers bans).
 *
 * Solution:
 * The platform autonomously researches high-RPM niches, designs the complete channel identity,
 * SEO metadata, 4 recurring Long-Form pillar series, and 90-day monetization roadmap, then outputs
 * a 60-second Guided Provisioning Kit -> 1-click OAuth connect so the platform takes over 100% of
 * ongoing production, Shorts funneling, analytics, and monetization optimization.
 */

const NICHE_BENCHMARKS = {
  'ai-engineering': {
    label: 'AI Engineering & Developer Systems',
    estimatedRpmUsd: 16.5,
    competitionIndex: 0.58,
    monetizationVelocityDays: 75,
    palette: { bg: '#0B0F19', accent: '#38BDF8', highlight: '#22C55E', text: '#F8FAFC' },
    pillarTemplates: [
      'Deep-Dive Architecture Breakdowns (12-18 min)',
      'Real-World Benchmarks & Teardowns (10-15 min)',
      'Build-From-Scratch Production Systems (15-20 min)',
      'Weekly AI Engineering Briefing (8-12 min)',
    ],
  },
  'personal-finance': {
    label: 'Personal Finance & Wealth Systems',
    estimatedRpmUsd: 19.0,
    competitionIndex: 0.74,
    monetizationVelocityDays: 90,
    palette: { bg: '#0A0E14', accent: '#F59E0B', highlight: '#10B981', text: '#F8FAFC' },
    pillarTemplates: [
      'Case Study Wealth Breakdowns (10-14 min)',
      'Tax, Index & Cashflow Frameworks (12-16 min)',
      'Financial Mistake Post-Mortems (8-12 min)',
      'Macro Trend Explainers (10-15 min)',
    ],
  },
  'cinema-lore': {
    label: 'Cinema Analysis, Lore & Franchise Breakdowns',
    estimatedRpmUsd: 7.5,
    competitionIndex: 0.62,
    monetizationVelocityDays: 55,
    palette: { bg: '#09090B', accent: '#EF4444', highlight: '#FACC15', text: '#FAFAFA' },
    pillarTemplates: [
      'Trailer & Scene Frame-by-Frame Theories (10-15 min)',
      'Complete Character Timeline Essays (14-20 min)',
      'Box Office & Studio Strategy Breakdowns (8-12 min)',
      'Hidden Details & Comic Lore Comparisons (10-14 min)',
    ],
  },
  'hardware-robotics': {
    label: 'Robotics, Embedded Systems & Hardware Engineering',
    estimatedRpmUsd: 13.5,
    competitionIndex: 0.41,
    monetizationVelocityDays: 65,
    palette: { bg: '#0D1117', accent: '#06B6D4', highlight: '#F97316', text: '#F0F6FC' },
    pillarTemplates: [
      'PCB to Prototype Engineering Logs (12-18 min)',
      'Autonomous Robot Architecture Deep Dives (10-16 min)',
      'Sensor & Microcontroller Benchmarks (8-12 min)',
      'Real-World Robotics Failure Analysis (10-14 min)',
    ],
  },
};

function slugifyHandle(name) {
  return (
    '@' +
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 24)
  );
}

/**
 * Generates a complete, monetization-ready Channel Blueprint for a target niche.
 */
export function generateChannelBlueprint({ nicheKey, customName, language = 'en', region = 'Global' }) {
  const benchmark = NICHE_BENCHMARKS[nicheKey] || {
    label: nicheKey || 'Original Commentary & Deep Dives',
    estimatedRpmUsd: 10.0,
    competitionIndex: 0.55,
    monetizationVelocityDays: 80,
    palette: { bg: '#0E0E11', accent: '#6366F1', highlight: '#22C55E', text: '#F8FAFC' },
    pillarTemplates: [
      'Deep-Dive Explainer Essays (12-16 min)',
      'Step-by-Step Practical Guides (10-15 min)',
      'Data-Backed Comparisons (8-12 min)',
      'Weekly Industry Synthesis (8-10 min)',
    ],
  };

  const proposedName = customName?.trim() || `${benchmark.label.split('&')[0].trim()} Lab`;
  const proposedHandle = slugifyHandle(proposedName);

  // Opportunity score: rewards high RPM and lower competition
  const opportunityScore = Number(
    Math.min(100, benchmark.estimatedRpmUsd * 3.8 + (1 - benchmark.competitionIndex) * 45).toFixed(1)
  );

  return {
    nicheKey: nicheKey || 'custom',
    nicheLabel: benchmark.label,
    proposedName,
    proposedHandle,
    language,
    region,
    opportunityScore,
    targetRpmUsd: benchmark.estimatedRpmUsd,
    brandVoice: 'Authoritative, data-backed, original commentary with tight pacing and zero fluff.',
    contentStrategy: {
      model: 'HUB_AND_SPOKE',
      longFormCadence: '2x / week (10–18 min high-retention pillars)',
      shortFormCadence: '6–10x / week (3–5 derivative funnel Shorts per pillar linking via Related Video)',
      telegramCrossPost: 'Auto-post Short teaser + poll to linked Telegram Channel for algorithmic For You discovery',
    },
    contentPillars: benchmark.pillarTemplates,
    brandKit: {
      palette: benchmark.palette,
      typography: { heading: 'Space Grotesk', body: 'Inter', mono: 'JetBrains Mono' },
      avatarPrompt: `Minimalist geometric emblem for "${proposedName}", high contrast ${benchmark.palette.accent} on ${benchmark.palette.bg}, crisp vector brand mark, no text`,
      bannerSpec: '2560x1440px with 1546x423px safe center zone featuring tagline and upload cadence',
    },
    seoDescription: `${proposedName} breaks down ${benchmark.label.toLowerCase()} with original research, real-world benchmarks, and actionable deep dives every week. Subscribe for long-form analysis and rapid Shorts breakdowns.`,
    monetizationRoadmap: {
      phase1_ypp: {
        goal: '1,000 subscribers + 4,000 valid public watch hours (primary via Long-Form Pillars)',
        estimatedDays: benchmark.monetizationVelocityDays,
      },
      phase2_preYppRevenue: [
        'Curated high-relevance affiliate links with explicit FTC disclosure',
        'Digital templates / Notion / GitHub starter kits linked in pinned comments',
        'Telegram Community Star Subscriptions for bonus breakdowns',
      ],
      phase3_scale: [
        'YouTube AdSense (target ~$' + benchmark.estimatedRpmUsd + ' RPM on 8+ min mid-roll eligible videos)',
        'Dedicated 60s mid-roll brand integrations once avg long-form views > 10,000',
      ],
    },
    assistedProvisioningSteps: [
      '1. Open https://studio.youtube.com -> Settings -> Channel -> Create a new channel (Brand Account).',
      `2. Set Channel Name to "${proposedName}" and Handle to "${proposedHandle}".`,
      '3. Paste the generated SEO description and upload the generated avatar/banner.',
      '4. Click "Connect Channel via OAuth" in SIMPLYYTR (/api/auth/youtube) to hand off 24/7 operations.',
    ],
    status: 'PROPOSED',
  };
}

export function listSupportedNiches() {
  return Object.entries(NICHE_BENCHMARKS).map(([key, v]) => ({
    key,
    label: v.label,
    estimatedRpmUsd: v.estimatedRpmUsd,
    competitionIndex: v.competitionIndex,
  }));
}
