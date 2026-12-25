/**
 * SIMPLYYTR 3.5 — Clipping & Earning Bounty Engine (2026 Content Rewards / Whop / Vyro / X)
 *
 * Implements the 2026 Pay-Per-View Clipping Economy:
 *  - Brands/creators fund campaigns ($0.80 - $2.00+ CPM, YouTube Shorts median ~$1.43, Tech/Health ~$2.00)
 *  - Explicit creator footage + brief = copyright-cleared day-1 cashflow (zero follower minimum!)
 *  - Tracks platform fee (typically 10%), min view floor, per-clip cap ($200), remaining budget,
 *    brief compliance, and Realized Effective CPM across all posted clips.
 */

const PLATFORM_MULTIPLIERS = {
  YOUTUBE_SHORTS: 1.15, // Highest median CPM in Nov 2026 ($1.43)
  INSTAGRAM_REELS: 1.05,
  TIKTOK: 1.0,
  X: 0.95,
};

/**
 * Computes exact net take-home payout for a single clip submission under real campaign rules.
 */
export function calculateClipNetPayout({
  verifiedViews = 0,
  cpmUsd = 1.0,
  platformFeePct = 10.0,
  minViewsThreshold = 2000,
  maxPayoutPerClipUsd = 200.0,
  remainingBudgetUsd = 5000.0,
}) {
  if (verifiedViews < minViewsThreshold || remainingBudgetUsd <= 0) {
    return {
      eligible: false,
      reason: verifiedViews < minViewsThreshold ? 'BELOW_MIN_VIEWS_FLOOR' : 'CAMPAIGN_BUDGET_EXHAUSTED',
      grossUsd: 0,
      platformFeeUsd: 0,
      netTakeHomeUsd: 0,
    };
  }

  const rawGross = (verifiedViews / 1000) * cpmUsd;
  const cappedGross = Math.min(rawGross, maxPayoutPerClipUsd, remainingBudgetUsd);
  const platformFeeUsd = Number((cappedGross * (platformFeePct / 100)).toFixed(2));
  const netTakeHomeUsd = Number((cappedGross - platformFeeUsd).toFixed(2));

  return {
    eligible: true,
    grossUsd: Number(cappedGross.toFixed(2)),
    platformFeeUsd,
    netTakeHomeUsd,
    hitClipCap: rawGross >= maxPayoutPerClipUsd,
  };
}

/**
 * Ranks active clipping campaigns by Expected Net ROI Score (accounting for net CPM,
 * remaining budget health, clip cap headroom, and allowed high-CPM platforms).
 */
export function rankClippingCampaigns(campaigns = []) {
  return campaigns
    .filter((c) => c.status !== 'EXHAUSTED' && Number(c.remainingBudgetUsd || 0) > 0)
    .map((c) => {
      const feeFactor = 1 - Number(c.platformFeePct ?? 10) / 100;
      const netCpmUsd = Number((Number(c.cpmUsd || 0) * feeFactor).toFixed(3));
      const bestPlatformMult = Math.max(
        1.0,
        ...(c.allowedPlatforms || ['YOUTUBE_SHORTS']).map((p) => PLATFORM_MULTIPLIERS[p] || 1.0)
      );
      const budgetHealth = Math.min(1, Number(c.remainingBudgetUsd || 0) / 1000);
      const capHeadroom = Math.min(1, Number(c.maxPayoutPerClipUsd || 200) / 200);
      const roiScore = Number((netCpmUsd * 40 * bestPlatformMult + budgetHealth * 15 + capHeadroom * 10).toFixed(1));

      return {
        ...c,
        netCpmUsd,
        roiScore,
      };
    })
    .sort((a, b) => b.roiScore - a.roiScore);
}

/**
 * Validates a clip against the campaign brief BEFORE posting so clips don't get rejected.
 */
export function validateClipAgainstBrief({ campaign, clip }) {
  const issues = [];
  const durationSec = Number(clip.endSec || 0) - Number(clip.startSec || 0);

  if (durationSec < (campaign.minDurationSec || 15)) {
    issues.push(`Clip too short (${durationSec}s < min ${campaign.minDurationSec || 15}s).`);
  }
  if (durationSec > (campaign.maxDurationSec || 60)) {
    issues.push(`Clip too long (${durationSec}s > max ${campaign.maxDurationSec || 60}s).`);
  }
  if (Array.isArray(campaign.allowedPlatforms) && !campaign.allowedPlatforms.includes(clip.platform)) {
    issues.push(`Platform "${clip.platform}" is not eligible for this campaign.`);
  }

  const captionLower = String(clip.captionText || '').toLowerCase();
  for (const tag of campaign.requiredHashtags || []) {
    if (!captionLower.includes(tag.toLowerCase())) {
      issues.push(`Missing required campaign hashtag: ${tag}`);
    }
  }
  if (campaign.requiredMention && !captionLower.includes(campaign.requiredMention.toLowerCase())) {
    issues.push(`Missing required campaign mention: ${campaign.requiredMention}`);
  }

  return {
    passed: issues.length === 0,
    durationSec,
    issues,
  };
}

/**
 * Summarizes total Clipping & Earning ledger performance including Realized Effective CPM
 * (total net paid / total views across approved + rejected clips).
 */
export function summarizeClippingLedger(submissions = []) {
  let totalViews = 0;
  let approvedViews = 0;
  let totalNetUsd = 0;
  let approvedCount = 0;
  let rejectedCount = 0;

  for (const s of submissions) {
    const v = Number(s.verifiedViews || 0);
    totalViews += v;
    if (s.payoutStatus === 'APPROVED' || s.payoutStatus === 'PAID') {
      approvedViews += v;
      totalNetUsd += Number(s.estimatedNetUsd || 0);
      approvedCount += 1;
    } else if (s.payoutStatus === 'REJECTED') {
      rejectedCount += 1;
    }
  }

  const realizedEffectiveCpmUsd = totalViews > 0 ? Number(((totalNetUsd / totalViews) * 1000).toFixed(3)) : 0;

  return {
    totalSubmissions: submissions.length,
    approvedCount,
    rejectedCount,
    totalViews,
    approvedViews,
    totalNetUsd: Number(totalNetUsd.toFixed(2)),
    realizedEffectiveCpmUsd,
  };
}
