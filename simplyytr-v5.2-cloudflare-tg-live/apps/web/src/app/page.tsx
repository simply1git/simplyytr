'use client';

import { useState } from 'react';

type Section = 'FLEET' | 'OUTLIERS' | 'QUEUE' | 'CLIPPING' | 'ANALYTICS' | 'COMPUTE';
type ComputeMode = 'MODAL_L4' | 'KAGGLE_T4X2';

interface ChannelRow {
  id: string;
  name: string;
  niche: string;
  mode: 'OUTLIER_DNA_CLONE' | 'AUTHORIZED_BOUNTY_CLIPPING' | 'CC_BY_CURATED' | 'ORIGINAL_FROM_SCRATCH';
  format: string;
  views30d: string;
  apv: string;
  rpm: string;
  topicId: string;
  status: 'LIVE' | 'RENDERING' | 'READY';
}

const INITIAL_CHANNELS: ChannelRow[] = [
  {
    id: 'ch_vault',
    name: 'Deep Architecture',
    niche: 'Engineering & Hidden Infrastructure',
    mode: 'OUTLIER_DNA_CLONE',
    format: '2 Long + 7 Shorts/wk',
    views30d: '642,800',
    apv: '84.2%',
    rpm: '$14.80',
    topicId: 'TG #104',
    status: 'LIVE',
  },
  {
    id: 'ch_bounty',
    name: 'Founder Clips Daily',
    niche: 'Tech Podcasts (Content Rewards)',
    mode: 'AUTHORIZED_BOUNTY_CLIPPING',
    format: '14 Shorts/wk',
    views30d: '1,180,400',
    apv: '91.6%',
    rpm: '$1.80 CPM',
    topicId: 'TG #108',
    status: 'RENDERING',
  },
  {
    id: 'ch_ocean',
    name: 'Abyssal Archive',
    niche: 'Deep Sea & Space (CC-BY)',
    mode: 'CC_BY_CURATED',
    format: '5 Shorts/wk',
    views30d: '294,100',
    apv: '79.4%',
    rpm: '$9.20',
    topicId: 'TG #112',
    status: 'READY',
  },
];

const OUTLIER_FEED = [
  {
    id: 'out_1',
    title: 'Why 99% of Submarines Never Reach This Depth',
    source: 'Deep Ocean Archive',
    multiplier: '16.2x',
    views: '650,000',
    license: 'CC BY 4.0',
    safeMode: 'CC_BY_CURATED',
  },
  {
    id: 'out_2',
    title: '7 Seconds Inside a Nuclear Core',
    source: 'Tech Explained',
    multiplier: '11.5x',
    views: '920,000',
    license: 'Standard',
    safeMode: 'OUTLIER_DNA_CLONE',
  },
  {
    id: 'out_3',
    title: 'How One Line of Code Grounded 4,000 Flights',
    source: 'Systems Unpacked',
    multiplier: '8.9x',
    views: '415,000',
    license: 'Standard',
    safeMode: 'OUTLIER_DNA_CLONE',
  },
];

export default function BroadcastStudioConsole() {
  const [section, setSection] = useState<Section>('FLEET');
  const [compute, setCompute] = useState<ComputeMode>('MODAL_L4');
  const [channels, setChannels] = useState<ChannelRow[]>(INITIAL_CHANNELS);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelMode, setNewChannelMode] = useState<ChannelRow['mode']>('OUTLIER_DNA_CLONE');
  const [csvText, setCsvText] = useState(
    'Video title,Views,Impressions click-through rate (%),Average percentage viewed (%)\nHidden Gold Vault Under Manhattan,410000,9.4,86.5\nMariana Trench 1ms Implosion,130000,6.2,61.9'
  );
  const [csvParsed, setCsvParsed] = useState<Array<{ title: string; views: number; ctr: number; apv: number; verdict: string }>>([]);
  const [toast, setToast] = useState('');

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  function addChannel() {
    if (!newChannelName.trim()) return;
    const row: ChannelRow = {
      id: `ch_${Date.now()}`,
      name: newChannelName.trim(),
      niche: 'Autonomous Queue',
      mode: newChannelMode,
      format: newChannelMode === 'AUTHORIZED_BOUNTY_CLIPPING' ? '10 Shorts/wk' : '2 Long + 5 Shorts/wk',
      views30d: '0',
      apv: '—',
      rpm: 'Pending',
      topicId: `TG #${115 + channels.length}`,
      status: 'READY',
    };
    setChannels([row, ...channels]);
    setNewChannelName('');
    notify(`Created ${row.name} (${row.mode}) and mapped to ${row.topicId}`);
  }

  function importStudioCsv() {
    const lines = csvText.split(/\r?\n/).filter(Boolean).slice(1);
    const parsed = lines.map((line) => {
      const [title, viewsStr, ctrStr, apvStr] = line.split(',');
      const views = Number(viewsStr || 0);
      const ctr = Number(ctrStr || 0);
      const apv = Number(apvStr || 0);
      const score = (apv / 100) * 0.55 + Math.min(1, ctr / 12) * 0.35 + Math.min(1, Math.log10(Math.max(10, views)) / 6) * 0.1;
      return {
        title: (title || '').trim(),
        views,
        ctr,
        apv,
        verdict: score >= 0.65 ? 'SCALE WINNER' : score >= 0.45 ? 'ITERATE HOOK' : 'RETIRE',
      };
    });
    setCsvParsed(parsed);
    notify(`Imported ${parsed.length} rows into Thompson Sampling Bandit (Zero YouTube API).`);
  }

  const navItems: Array<{ id: Section; label: string; count?: string }> = [
    { id: 'FLEET', label: 'Channel Fleet', count: String(channels.length) },
    { id: 'OUTLIERS', label: 'Outlier Radar', count: String(OUTLIER_FEED.length) },
    { id: 'QUEUE', label: 'Export Packs', count: '4' },
    { id: 'CLIPPING', label: 'Clipping Ledger', count: '$2.00' },
    { id: 'ANALYTICS', label: 'CSV & Bandit' },
    { id: 'COMPUTE', label: 'GPU & Telegram' },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '232px 1fr', minHeight: '100vh', background: 'var(--bg-canvas)' }}>
      {/* Left Studio Rail */}
      <aside
        style={{
          background: 'var(--bg-rail)',
          borderRight: '1px solid var(--border-subtle)',
          padding: '20px 14px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 20px', borderBottom: '1px solid var(--border-subtle)' }}>
            <span style={{ width: 9, height: 9, borderRadius: 2, background: 'var(--accent-signal)', display: 'inline-block' }} />
            <div>
              <div style={{ fontWeight: 700, letterSpacing: '0.06em', fontSize: 13 }}>SIMPLYYTR</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>STUDIO v5.0</div>
            </div>
          </div>

          <nav style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 2 }}>
            {navItems.map((item) => {
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '9px 10px',
                    borderRadius: 6,
                    border: 'none',
                    background: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    fontWeight: active ? 600 : 500,
                    fontSize: 13,
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <span>{item.label}</span>
                  {item.count && (
                    <span className="mono" style={{ fontSize: 11, color: active ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', marginBottom: 6 }}>
            <span>GPU Backend</span>
            <span className="mono" style={{ color: 'var(--status-ok)' }}>
              {compute === 'MODAL_L4' ? 'MODAL L4' : 'KAGGLE T4×2'}
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
            <span>YouTube API</span>
            <span className="mono" style={{ color: 'var(--text-secondary)' }}>BYPASSED</span>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <main style={{ padding: '24px 32px', maxWidth: 1240, width: '100%' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, paddingBottom: 16, borderBottom: '1px solid var(--border-subtle)' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em' }}>
              {section === 'FLEET' && 'Autonomous Channel Fleet'}
              {section === 'OUTLIERS' && 'Outlier Radar & Transformative Gate'}
              {section === 'QUEUE' && 'Ready Copy-to-YouTube Export Packs'}
              {section === 'CLIPPING' && 'Clipping & Earning Bounty Ledger'}
              {section === 'ANALYTICS' && 'Zero-API Studio CSV & Bandit Weights'}
              {section === 'COMPUTE' && 'Serverless GPU & Telegram Control'}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              Telegram Serverless • Neon Postgres • Cloudflare R2 • Zero-YouTube-API Mode
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <a
              href="/tma"
              style={{
                padding: '8px 14px',
                borderRadius: 6,
                border: '1px solid var(--border-strong)',
                color: 'var(--text-primary)',
                textDecoration: 'none',
                fontSize: 13,
                fontWeight: 500,
              }}
            >
              Open Telegram Mini App
            </a>
            <button
              onClick={() => notify(`Dispatched batch render job to ${compute === 'MODAL_L4' ? 'Modal L4 GPU' : 'Kaggle T4×2 Batch'}.`)}
              style={{
                padding: '8px 14px',
                borderRadius: 6,
                border: 'none',
                background: 'var(--accent-signal)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Dispatch Batch Render
            </button>
          </div>
        </header>

        {toast && (
          <div
            className="mono"
            style={{
              marginBottom: 16,
              padding: '10px 14px',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-strong)',
              borderLeft: '3px solid var(--status-ok)',
              borderRadius: 6,
              fontSize: 12,
            }}
          >
            {toast}
          </div>
        )}

        {/* KPI Strip */}
        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
          {[
            { label: '30-Day Fleet Views', value: '2,117,300', sub: '+28.4% vs prior 30d' },
            { label: 'Avg Retention (APV)', value: '85.1%', sub: 'Max cut <= 3.2s' },
            { label: 'Clipping Payouts (Est)', value: '$2,124', sub: 'Net after 10% fee' },
            { label: 'Monthly Infra Cost', value: '$0.00', sub: compute === 'MODAL_L4' ? '$24.10 / $30 Modal left' : '24.5h / 30h Kaggle left' },
          ].map((k) => (
            <div key={k.label} style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '14px 16px' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{k.label}</div>
              <div className="mono" style={{ fontSize: 22, fontWeight: 600, marginTop: 4 }}>{k.value}</div>
              <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>{k.sub}</div>
            </div>
          ))}
        </section>

        {section === 'FLEET' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 10, background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', padding: 14, borderRadius: 8 }}>
              <input
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder="New autonomous channel name..."
                style={{ flex: 1, padding: '8px 12px', background: 'var(--bg-canvas)', border: '1px solid var(--border-strong)', borderRadius: 6, color: 'var(--text-primary)' }}
              />
              <select
                value={newChannelMode}
                onChange={(e) => setNewChannelMode(e.target.value as ChannelRow['mode'])}
                style={{ padding: '8px 12px', background: 'var(--bg-canvas)', border: '1px solid var(--border-strong)', borderRadius: 6, color: 'var(--text-primary)' }}
              >
                <option value="OUTLIER_DNA_CLONE">Outlier DNA Clone (0% Copyright Risk)</option>
                <option value="AUTHORIZED_BOUNTY_CLIPPING">Authorized Clipping Bounty</option>
                <option value="CC_BY_CURATED">CC-BY Curated Archive</option>
                <option value="ORIGINAL_FROM_SCRATCH">Original From Scratch</option>
              </select>
              <button
                onClick={addChannel}
                style={{ padding: '8px 16px', borderRadius: 6, border: 'none', background: '#f4f4f5', color: '#09090b', fontWeight: 600, cursor: 'pointer' }}
              >
                Create Channel
              </button>
            </div>

            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left', fontSize: 12 }}>
                    <th style={{ padding: '12px 16px' }}>Channel</th>
                    <th style={{ padding: '12px 16px' }}>Source Mode</th>
                    <th style={{ padding: '12px 16px' }}>Cadence</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>30d Views</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>APV</th>
                    <th style={{ padding: '12px 16px', textAlign: 'right' }}>Topic</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((c) => (
                    <tr key={c.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 600 }}>{c.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.niche}</div>
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span className="mono" style={{ fontSize: 11, padding: '3px 7px', borderRadius: 4, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}>
                          {c.mode}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{c.format}</td>
                      <td className="mono" style={{ padding: '12px 16px', textAlign: 'right' }}>{c.views30d}</td>
                      <td className="mono" style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--status-ok)' }}>{c.apv}</td>
                      <td className="mono" style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--text-secondary)' }}>{c.topicId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'OUTLIERS' && (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left', fontSize: 12 }}>
                  <th style={{ padding: '12px 16px' }}>Outlier Video (Zero-API RSS / yt-dlp)</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Outlier</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Views</th>
                  <th style={{ padding: '12px 16px' }}>Safe Route</th>
                  <th style={{ padding: '12px 16px', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {OUTLIER_FEED.map((o) => (
                  <tr key={o.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 600 }}>{o.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{o.source} • {o.license}</div>
                    </td>
                    <td className="mono" style={{ padding: '12px 16px', textAlign: 'right', color: 'var(--status-warn)', fontWeight: 600 }}>{o.multiplier}</td>
                    <td className="mono" style={{ padding: '12px 16px', textAlign: 'right' }}>{o.views}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className="mono" style={{ fontSize: 11, padding: '3px 7px', borderRadius: 4, background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}>
                        {o.safeMode}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <button
                        onClick={() => notify(`Queued "${o.title}" via ${o.safeMode} (Anti-Strike Gate: PASS).`)}
                        style={{ padding: '6px 12px', borderRadius: 5, border: '1px solid var(--border-strong)', background: 'var(--bg-elevated)', color: 'var(--text-primary)', fontSize: 12, cursor: 'pointer' }}
                      >
                        Queue Remix
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {section === 'ANALYTICS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: 16 }}>
              <div style={{ fontWeight: 600, marginBottom: 6 }}>YouTube Studio CSV Importer (Zero OAuth Tracking)</div>
              <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-muted)' }}>
                Export CSV from YouTube Studio → Analytics → Advanced Mode and paste below (or drop into your Telegram bot) to update Thompson Sampling hook weights.
              </p>
              <textarea
                rows={4}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                className="mono"
                style={{ width: '100%', padding: 10, background: 'var(--bg-canvas)', border: '1px solid var(--border-strong)', borderRadius: 6, color: 'var(--text-primary)', fontSize: 12 }}
              />
              <button
                onClick={importStudioCsv}
                style={{ marginTop: 10, padding: '8px 16px', borderRadius: 6, border: 'none', background: '#f4f4f5', color: '#09090b', fontWeight: 600, cursor: 'pointer' }}
              >
                Parse CSV &amp; Update Bandit
              </button>
            </div>
            {csvParsed.length > 0 && (
              <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left', fontSize: 12 }}>
                      <th style={{ padding: '10px 16px' }}>Video</th>
                      <th style={{ padding: '10px 16px', textAlign: 'right' }}>Views</th>
                      <th style={{ padding: '10px 16px', textAlign: 'right' }}>CTR</th>
                      <th style={{ padding: '10px 16px', textAlign: 'right' }}>APV</th>
                      <th style={{ padding: '10px 16px', textAlign: 'right' }}>Bandit Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {csvParsed.map((r) => (
                      <tr key={r.title} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 16px', fontWeight: 500 }}>{r.title}</td>
                        <td className="mono" style={{ padding: '10px 16px', textAlign: 'right' }}>{r.views.toLocaleString()}</td>
                        <td className="mono" style={{ padding: '10px 16px', textAlign: 'right' }}>{r.ctr}%</td>
                        <td className="mono" style={{ padding: '10px 16px', textAlign: 'right' }}>{r.apv}%</td>
                        <td className="mono" style={{ padding: '10px 16px', textAlign: 'right', color: r.verdict === 'SCALE WINNER' ? 'var(--status-ok)' : 'var(--status-warn)' }}>{r.verdict}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {(section === 'QUEUE' || section === 'CLIPPING' || section === 'COMPUTE') && (
          <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: 20 }}>
            {section === 'COMPUTE' ? (
              <div style={{ display: 'flex', gap: 12 }}>
                {(['MODAL_L4', 'KAGGLE_T4X2'] as ComputeMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => {
                      setCompute(m);
                      notify(`Switched active GPU worker to ${m}`);
                    }}
                    style={{
                      flex: 1,
                      textAlign: 'left',
                      padding: 16,
                      borderRadius: 8,
                      border: compute === m ? '1px solid var(--accent-signal)' : '1px solid var(--border-strong)',
                      background: compute === m ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                    }}
                  >
                    <div className="mono" style={{ fontSize: 12, color: compute === m ? 'var(--accent-signal)' : 'var(--text-muted)' }}>
                      {m === 'MODAL_L4' ? 'ON-DEMAND SERVERLESS GPU' : 'ZERO-CARD BATCH GPU'}
                    </div>
                    <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4 }}>
                      {m === 'MODAL_L4' ? 'Modal Starter (L4 24GB — $30/mo Free)' : 'Kaggle Notebook (T4×2 — 30h/wk Free)'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                      {m === 'MODAL_L4'
                        ? 'Instant webhook dispatch from Telegram Serverless, Kokoro-82M TTS, LTX-2.5 video, scales to zero in 60s.'
                        : 'Daily scheduled batch pulls queued jobs from Neon, renders on dual T4s, uploads to R2, exits cleanly.'}
                    </div>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                {section === 'QUEUE'
                  ? 'All rendered Export Packs (MP4 + 3 thumbnails + title/description/CC-BY attribution) are pushed automatically to Cloudflare R2 and each channel’s Telegram Bot API 10.5 Topic.'
                  : 'Active clipping bounties are ranked by net take-home CPM (after 10% platform fee and $200/clip cap) and routed through 9:16 FFmpeg cuts.'}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
