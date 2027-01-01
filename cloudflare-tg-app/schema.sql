-- SIMPLYYTR 5.2 — Cloudflare D1 SQLite Schema (Always Free: 5 GB)

CREATE TABLE IF NOT EXISTS creators (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  persona TEXT NOT NULL,
  niche TEXT NOT NULL,
  mode TEXT NOT NULL DEFAULT 'OUTLIER_DNA_CLONE',
  voice_engine TEXT NOT NULL DEFAULT 'KOKORO_82M',
  cadence TEXT NOT NULL DEFAULT '2 Long + 7 Shorts/wk',
  telegram_topic_id INTEGER DEFAULT 0,
  rss_feed_ids TEXT DEFAULT '[]',
  running INTEGER NOT NULL DEFAULT 1,
  stage TEXT NOT NULL DEFAULT 'READY',
  views_30d INTEGER NOT NULL DEFAULT 0,
  apv_pct REAL NOT NULL DEFAULT 0,
  ctr_pct REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL DEFAULT 'cr_2',
  episode_slug TEXT NOT NULL,
  clip_type TEXT NOT NULL DEFAULT 'SHORT',
  title TEXT NOT NULL,
  alt_titles_json TEXT DEFAULT '[]',
  description TEXT DEFAULT '',
  tags_json TEXT DEFAULT '[]',
  hashtags_json TEXT DEFAULT '[]',
  r2_video_key TEXT NOT NULL,
  r2_thumb_key TEXT,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  rights_status TEXT NOT NULL DEFAULT 'VERIFY_RIGHTS',
  youtube_status TEXT NOT NULL DEFAULT 'READY',
  youtube_url TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  uploaded_at TEXT
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  title TEXT NOT NULL,
  format TEXT NOT NULL DEFAULT '9:16',
  hook_line TEXT,
  script_body TEXT,
  loop_bridge TEXT,
  edl_json TEXT DEFAULT '',
  max_cut_sec REAL NOT NULL DEFAULT 2.8,
  compute_backend TEXT NOT NULL DEFAULT 'MODAL_L4',
  status TEXT NOT NULL DEFAULT 'QUEUED',
  media_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS outliers (
  video_id TEXT PRIMARY KEY,
  channel_id TEXT,
  title TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  multiplier REAL NOT NULL DEFAULT 1.0,
  license TEXT NOT NULL DEFAULT 'STANDARD_YOUTUBE',
  recommended_mode TEXT NOT NULL DEFAULT 'OUTLIER_DNA_CLONE',
  discovered_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bandit_weights (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id TEXT NOT NULL,
  arm TEXT NOT NULL,
  alpha REAL NOT NULL DEFAULT 2.0,
  beta REAL NOT NULL DEFAULT 2.0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(creator_id, arm)
);

CREATE TABLE IF NOT EXISTS bounties (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  marketplace TEXT NOT NULL,
  gross_cpm REAL NOT NULL,
  clip_cap_usd REAL NOT NULL DEFAULT 200,
  budget_left_usd REAL NOT NULL DEFAULT 0,
  earned_usd REAL NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS system_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Fail-closed content packages: every autonomous candidate is stored here with
-- its grounding evidence + verification outcome before it can become a render job.
CREATE TABLE IF NOT EXISTS content_packages (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL,
  job_id TEXT,
  source_video_id TEXT,
  topic TEXT NOT NULL DEFAULT '',
  source_url TEXT DEFAULT '',
  source_title TEXT DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  hook_line TEXT DEFAULT '',
  script_body TEXT DEFAULT '',
  loop_bridge TEXT DEFAULT '',
  format TEXT NOT NULL DEFAULT '9:16',
  claims_json TEXT NOT NULL DEFAULT '[]',
  evidence_json TEXT NOT NULL DEFAULT '[]',
  total_claims INTEGER NOT NULL DEFAULT 0,
  verified_claims INTEGER NOT NULL DEFAULT 0,
  compliance_passed INTEGER NOT NULL DEFAULT 0,
  contract_valid INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'NEEDS_REVIEW',
  decision_reason TEXT DEFAULT '',
  package_fingerprint TEXT,
  autonomy_mode TEXT NOT NULL DEFAULT 'SUPERVISED',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_content_packages_status ON content_packages(status);
CREATE INDEX IF NOT EXISTS idx_outliers_multiplier ON outliers(multiplier DESC);

-- Starter Seed Data
INSERT OR IGNORE INTO system_state (key, value) VALUES ('platform_paused', '0');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('autonomy_mode', 'SUPERVISED');

INSERT OR IGNORE INTO creators (id, name, persona, niche, mode, voice_engine, cadence, telegram_topic_id, running, stage, views_30d, apv_pct, ctr_pct) VALUES
  ('cr_1', 'Deep Architecture', 'Investigative Engineering Narrator', 'Hidden Infrastructure & Vaults', 'OUTLIER_DNA_CLONE', 'KOKORO_82M', '2 Long + 7 Shorts/wk', 104, 1, 'SCOUTING RSS', 642800, 84.2, 9.1),
  ('cr_2', 'Founder Clips Daily', 'High-Tempo Podcast Clipper', 'Paid Clipping Bounties', 'AUTHORIZED_BOUNTY_CLIPPING', 'CHATTERBOX', '14 Shorts/wk', 108, 1, 'READY', 1180400, 91.6, 8.4),
  ('cr_3', 'Abyssal Archive', 'Cinematic Ocean Storyteller', 'Deep Sea & Space (CC-BY)', 'CC_BY_CURATED', 'QWEN3_TTS', '1 Long + 5 Shorts/wk', 112, 1, 'READY', 294100, 79.4, 7.6);

INSERT OR IGNORE INTO bounties (id, name, marketplace, gross_cpm, clip_cap_usd, budget_left_usd, earned_usd) VALUES
  ('b_1', 'Tech Founder Podcast S4', 'CONTENT_REWARDS', 2.00, 200, 4500, 1120),
  ('b_2', 'Macro Finance Weekly', 'WHOP', 1.50, 250, 3000, 640);
