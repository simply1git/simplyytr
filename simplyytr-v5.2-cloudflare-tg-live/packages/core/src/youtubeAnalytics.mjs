/**
 * SIMPLYYTR 3.0 — Real YouTube Analytics API v2 Client
 * Replaces v2's broken HTML scraping & fabricated retentionScore formula.
 * Requires OAuth scope: https://www.googleapis.com/auth/yt-analytics.readonly
 */

export const REQUIRED_ANALYTICS_SCOPE = 'https://www.googleapis.com/auth/yt-analytics.readonly';

/**
 * Fetches real video performance metrics from YouTube Analytics API v2 (reports.query).
 */
export async function fetchVideoAnalyticsReport({
  accessToken,
  videoIds = [],
  startDate,
  endDate,
  includeRevenue = false,
  fetchImpl = fetch,
}) {
  if (!accessToken) throw new Error('accessToken is required for YouTube Analytics API v2');

  const end = endDate || new Date().toISOString().slice(0, 10);
  const start =
    startDate || new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const metricsList = [
    'views',
    'engagedViews',
    'estimatedMinutesWatched',
    'averageViewDuration',
    'averageViewPercentage',
    'subscribersGained',
  ];
  if (includeRevenue) metricsList.push('estimatedRevenue');

  const params = new URLSearchParams({
    ids: 'channel==MINE',
    startDate: start,
    endDate: end,
    dimensions: 'video',
    metrics: metricsList.join(','),
    sort: '-views',
    maxResults: '50',
  });

  if (videoIds.length > 0) {
    params.set('filters', `video==${videoIds.slice(0, 50).join(',')}`);
  }

  const url = `https://youtubeanalytics.googleapis.com/v2/reports?${params.toString()}`;
  const res = await fetchImpl(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`YouTube Analytics API v2 error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const headers = (data.columnHeaders || []).map((h) => h.name);
  const rows = Array.isArray(data.rows) ? data.rows : [];

  return rows.map((row) => {
    const record = {};
    headers.forEach((name, idx) => {
      record[name] = row[idx];
    });
    return {
      youtubeVideoId: String(record.video || ''),
      views: Number(record.views || 0),
      engagedViews: Number(record.engagedViews || 0),
      estimatedMinutesWatched: Number(record.estimatedMinutesWatched || 0),
      averageViewDuration: Number(record.averageViewDuration || 0),
      averageViewPercentage: Number(record.averageViewPercentage || 0),
      subscribersGained: Number(record.subscribersGained || 0),
      estimatedRevenueUsd: Number(record.estimatedRevenue || 0),
    };
  });
}
