/**
 * SIMPLYYTR 3.0 — YouTube Partner Program (YPP) & Multi-Stream Monetization Tracker
 * Tracks both YPP paths:
 *  - Long-Form Path (Primary): 1,000 subscribers + 4,000 public watch hours (365 days)
 *  - Shorts Path (Accelerator): 1,000 subscribers + 10,000,000 public Shorts views (90 days)
 */

export const YPP_THRESHOLDS = {
  SUBSCRIBERS: 1000,
  WATCH_HOURS_365D: 4000,
  SHORTS_VIEWS_90D: 10_000_000,
  FAN_FUNDING_SUBS: 500,
  FAN_FUNDING_WATCH_HOURS: 3000,
};

export function evaluateMonetizationStatus({
  subscribers = 0,
  watchHours365d = 0,
  shortsViews90d = 0,
  dailyWatchHoursVelocity = 0,
  monthlyLongFormViews = 0,
  estimatedRpmUsd = 10.0,
  monthlyAffiliateClicks = 0,
  affiliateConversionRate = 0.03,
  avgAffiliateCommissionUsd = 12.0,
}) {
  const subsProgressPct = Math.min(100, Number(((subscribers / YPP_THRESHOLDS.SUBSCRIBERS) * 100).toFixed(1)));
  const watchHoursProgressPct = Math.min(
    100,
    Number(((watchHours365d / YPP_THRESHOLDS.WATCH_HOURS_365D) * 100).toFixed(1))
  );
  const shortsProgressPct = Math.min(
    100,
    Number(((shortsViews90d / YPP_THRESHOLDS.SHORTS_VIEWS_90D) * 100).toFixed(2))
  );

  const yppEligible =
    subscribers >= YPP_THRESHOLDS.SUBSCRIBERS &&
    (watchHours365d >= YPP_THRESHOLDS.WATCH_HOURS_365D || shortsViews90d >= YPP_THRESHOLDS.SHORTS_VIEWS_90D);

  const fanFundingEligible =
    subscribers >= YPP_THRESHOLDS.FAN_FUNDING_SUBS && watchHours365d >= YPP_THRESHOLDS.FAN_FUNDING_WATCH_HOURS;

  const remainingWatchHours = Math.max(0, YPP_THRESHOLDS.WATCH_HOURS_365D - watchHours365d);
  const estimatedDaysToWatchHours =
    remainingWatchHours === 0
      ? 0
      : dailyWatchHoursVelocity > 0
      ? Math.ceil(remainingWatchHours / dailyWatchHoursVelocity)
      : null;

  const projectedAdSenseMonthlyUsd = Number(((monthlyLongFormViews / 1000) * estimatedRpmUsd).toFixed(2));
  const projectedAffiliateMonthlyUsd = Number(
    (monthlyAffiliateClicks * affiliateConversionRate * avgAffiliateCommissionUsd).toFixed(2)
  );

  return {
    yppEligible,
    fanFundingEligible,
    progress: {
      subsProgressPct,
      watchHoursProgressPct,
      shortsProgressPct,
      remainingWatchHours: Number(remainingWatchHours.toFixed(1)),
      estimatedDaysToWatchHours,
    },
    revenueForecast: {
      projectedAdSenseMonthlyUsd: yppEligible ? projectedAdSenseMonthlyUsd : 0,
      potentialPostYppAdSenseUsd: projectedAdSenseMonthlyUsd,
      projectedAffiliateMonthlyUsd,
      totalActiveMonthlyUsd: Number(
        ((yppEligible ? projectedAdSenseMonthlyUsd : 0) + projectedAffiliateMonthlyUsd).toFixed(2)
      ),
    },
  };
}
