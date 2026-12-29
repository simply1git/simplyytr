/**
 * SIMPLYYTR 5.0 — Zero-YouTube-API Discovery & Analytics Engine
 *
 * Replaces YouTube Data API v3 & YouTube Analytics API v2 completely:
 *   1. parseYouTubeRssFeed(xml)       — Official public YouTube Atom RSS feed (zero API key, zero quota)
 *   2. parseYouTubeStudioCsv(csvText) — Parses YouTube Studio "Advanced Mode" CSV exports (Views, CTR %, APV %)
 *      and converts them directly into Thompson Sampling Bandit reward updates.
 */

export function parseYouTubeRssFeed(xmlText = '') {
  const entries = [];
  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;
  while ((match = entryRegex.exec(xmlText)) !== null) {
    const block = match[1];
    const getTag = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`));
      return m ? m[1].trim() : '';
    };
    const viewsMatch = block.match(/<media:statistics[^>]*views="(\d+)"/);
    const videoId = getTag('yt:videoId');
    if (videoId) {
      entries.push({
        videoId,
        channelId: getTag('yt:channelId'),
        title: getTag('title').replace(/&amp;/g, '&').replace(/&quot;/g, '"'),
        publishedAt: getTag('published'),
        views: viewsMatch ? Number(viewsMatch[1]) : 0,
        url: `https://www.youtube.com/watch?v=${videoId}`,
      });
    }
  }
  return entries;
}

export async function fetchChannelRssFeed(channelId) {
  const url = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)',
    },
  });
  if (!res.ok) throw new Error(`RSS fetch failed (${res.status}) for channel ${channelId}`);
  const xml = await res.text();
  return parseYouTubeRssFeed(xml);
}

/**
 * Parses a YouTube Studio CSV export (Content / Table data.csv) into structured
 * retention metrics and computes Bandit arm reward scores (0..1) without OAuth.
 */
export function parseYouTubeStudioCsv(csvText = '') {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { rows: [], summary: { totalViews: 0, avgCtr: 0, avgApv: 0 } };

  const parseCsvLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (patterns) => headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const idxTitle = findCol(['video title', 'content', 'title']);
  const idxViews = findCol(['views']);
  const idxCtr = findCol(['impressions click-through rate', 'ctr']);
  const idxApv = findCol(['average percentage viewed', 'apv', 'retention']);
  const idxHook = findCol(['hook', 'style', 'strategy']);

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const title = idxTitle >= 0 ? cols[idxTitle] : `Video #${i}`;
    if (!title || title.toLowerCase() === 'total') continue;

    const views = Number((idxViews >= 0 ? cols[idxViews] : '0').replace(/[^0-9.]/g, '')) || 0;
    const ctrPct = Number((idxCtr >= 0 ? cols[idxCtr] : '0').replace(/[^0-9.]/g, '')) || 0;
    const apvPct = Number((idxApv >= 0 ? cols[idxApv] : '0').replace(/[^0-9.]/g, '')) || 0;
    const hookStrategy = idxHook >= 0 && cols[idxHook] ? cols[idxHook] : 'CURIOSITY_GAP';

    // Composite reward (0..1): 55% retention (APV), 35% packaging (CTR), 10% log-scale views
    const apvNorm = Math.min(1, apvPct / 100);
    const ctrNorm = Math.min(1, ctrPct / 12);
    const viewNorm = Math.min(1, Math.log10(Math.max(10, views)) / 6);
    const banditReward = Number((apvNorm * 0.55 + ctrNorm * 0.35 + viewNorm * 0.1).toFixed(4));

    rows.push({
      title,
      views,
      ctrPct,
      apvPct,
      hookStrategy,
      banditReward,
      verdict: banditReward >= 0.65 ? 'SCALE_WINNER' : banditReward >= 0.45 ? 'ITERATE_HOOK' : 'RETIRE_ANGLE',
    });
  }

  const totalViews = rows.reduce((s, r) => s + r.views, 0);
  const avgCtr = rows.length ? Number((rows.reduce((s, r) => s + r.ctrPct, 0) / rows.length).toFixed(2)) : 0;
  const avgApv = rows.length ? Number((rows.reduce((s, r) => s + r.apvPct, 0) / rows.length).toFixed(2)) : 0;

  return { rows, summary: { count: rows.length, totalViews, avgCtr, avgApv } };
}
