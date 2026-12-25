/**
 * SIMPLYYTR 3.0 — Thompson Sampling Multi-Armed Bandit Engine
 *
 * Replaces v2's broken epsilon-greedy enum-mismatch stub with real Beta-Bernoulli
 * Thompson Sampling per channel, optimizing real Average View Percentage (APV)
 * and subscriber conversion rather than raw view-count ratios.
 */

export const HOOK_STRATEGIES = [
  'CURIOSITY_GAP',
  'CONTRARIAN_TRUTH',
  'DATA_SHOCK',
  'STORY_ARC',
];

function sampleStandardNormal(rng = Math.random) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Marsaglia & Tsang Gamma(shape, 1) sampler for real Beta(alpha, beta) draws.
 */
function sampleGamma(shape, rng = Math.random) {
  if (shape < 1) {
    return sampleGamma(shape + 1, rng) * Math.pow(rng(), 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  while (true) {
    let x;
    let v;
    do {
      x = sampleStandardNormal(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x * x * x * x) return d * v;
    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(alpha, beta, rng = Math.random) {
  const x = sampleGamma(Math.max(0.01, alpha), rng);
  const y = sampleGamma(Math.max(0.01, beta), rng);
  return x / (x + y);
}

/**
 * Initializes default uninformative Beta(1, 1) priors for a channel.
 */
export function createDefaultBanditArms(channelId) {
  return HOOK_STRATEGIES.map((strategyName) => ({
    channelId,
    strategyName,
    alpha: 1.0,
    beta: 1.0,
    samples: 0,
    avgApv: 0,
  }));
}

/**
 * Selects the next hook strategy via Thompson Sampling across channel arms.
 */
export function selectThompsonStrategy(arms, rng = Math.random) {
  if (!Array.isArray(arms) || arms.length === 0) {
    throw new Error('Bandit arms array cannot be empty');
  }
  let bestArm = null;
  let bestDraw = -1;

  for (const arm of arms) {
    const draw = sampleBeta(arm.alpha, arm.beta, rng);
    if (draw > bestDraw) {
      bestDraw = draw;
      bestArm = arm;
    }
  }

  return {
    selectedStrategy: bestArm.strategyName,
    sampledScore: Number(bestDraw.toFixed(4)),
    posteriorMean: Number((bestArm.alpha / (bestArm.alpha + bestArm.beta)).toFixed(4)),
  };
}

/**
 * Updates a strategy arm's Beta posterior from real YouTube Analytics v2 metrics.
 * Reward is normalized [0, 1] combining Average View Percentage (target >= 50% for long-form, >= 85% for shorts)
 * and subscriber gain rate.
 */
export function updateBanditArm(arm, { averageViewPercentage, views, subscribersGained = 0, format = 'LONG_FORM' }) {
  const apvTarget = format === 'SHORT_FUNNEL' ? 85 : 50;
  const apvScore = Math.min(1, Math.max(0, (averageViewPercentage || 0) / apvTarget));
  const subRate = views > 0 ? Math.min(1, (subscribersGained / views) * 100) : 0; // 1% sub conversion = 1.0
  const reward = Number((0.75 * apvScore + 0.25 * subRate).toFixed(4));

  const nextSamples = (arm.samples || 0) + 1;
  const nextAvgApv = Number(
    (((arm.avgApv || 0) * (arm.samples || 0) + (averageViewPercentage || 0)) / nextSamples).toFixed(2)
  );

  return {
    ...arm,
    alpha: Number((arm.alpha + reward).toFixed(4)),
    beta: Number((arm.beta + (1 - reward)).toFixed(4)),
    samples: nextSamples,
    avgApv: nextAvgApv,
    lastReward: reward,
  };
}
