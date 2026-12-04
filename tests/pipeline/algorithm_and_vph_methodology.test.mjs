/**
 * SIMPLYYTR 3.5 — Beyondnikhil Algorithm, Live VPH & Packaging Blueprint Tests
 *
 * Verifies offline (zero external network calls):
 * 1. channel_fetcher._compute_vph_metrics & _classify_duration_tier compute deterministic VPH, age labels, and Step-3 duration tiers.
 * 2. youtube_packaging_suite.generate_youtube_package generates algorithm_prediction_blueprint (t=807s Reaction Model, Pool Keywords, Search Pillars, Step 4 note) alongside 3x A/B/C thumbnails & 4 P's.
 * 3. dynamic_podcast_pipeline._compute_clip_packaging_score scores high-conviction hooks above filler openings.
 * 4. Studio UI & canonical docs surface VPH badges and Step 2 Reaction Model telemetry.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const pyCandidates = [
  path.join(root, 'scratch', 'test_kokoro_venv', 'Scripts', 'python.exe'),
  'C:\\Users\\Hp\\AppData\\Local\\Programs\\Python\\Python312\\python.exe',
  'python',
];
const pyBin = pyCandidates.find((p) => p === 'python' || fs.existsSync(p)) || 'python';

console.log('===============================================================');
console.log(' SIMPLYYTR 3.5 — Algorithm Reaction Model & VPH Verification');
console.log('===============================================================\n');

const pyCheck = `
import json, sys
from datetime import datetime, timezone, timedelta

sys.path.insert(0, r"${path.join(root, 'scratch', 'shorts-pipeline', 'scripts').replace(/\\/g, '\\\\')}")
sys.path.insert(0, r"${path.join(root, 'local_tools', 'youtube').replace(/\\/g, '\\\\')}")

import channel_fetcher
import youtube_packaging_suite
import dynamic_podcast_pipeline

fixed_now = datetime(2026, 11, 27, 12, 0, 0, tzinfo=timezone.utc)
pub_10h = (fixed_now - timedelta(hours=10)).isoformat()
pub_100d = (fixed_now - timedelta(days=100)).isoformat()

v1 = channel_fetcher._compute_vph_metrics(5000, pub_10h, 900, now_utc=fixed_now)
assert v1["vph"] == 500.0, f"Expected 500.0 VPH, got {v1['vph']}"
assert v1["vph_status"] == "ACTIVE_MOMENTUM"
assert v1["duration_tier"] == "TIME_BUDGET_UNDER_20M"
assert v1["age_label"] == "10h ago"

v2 = channel_fetcher._compute_vph_metrics(12000, pub_100d, 1800, now_utc=fixed_now)
assert v2["vph"] == 5.0
assert v2["vph_status"] == "LOW_OR_STALE"
assert v2["duration_tier"] == "DEEP_DIVE_NEXT_TOKEN"

v3 = channel_fetcher._compute_vph_metrics(1000, None, 38, now_utc=fixed_now)
assert v3["vph"] is None
assert v3["vph_status"] == "UNKNOWN"
assert v3["duration_tier"] == "SHORT_LOOP"

pkg_long = youtube_packaging_suite.generate_youtube_package(
    title="How YouTube Algorithm Predicts Every View",
    guest_name="Beyondnikhil",
    guest_role="YouTube Strategist",
    topic="YouTube Algorithm Prediction & VPH Strategy",
    duration_sec=900.0,
    is_short=False,
    host_name="Studio",
    host_handle="@studio",
    show_name="Growth Lab",
    destination_channel="@growthclips",
)
assert "algorithm_prediction_blueprint" in pkg_long
bp = pkg_long["algorithm_prediction_blueprint"]
assert len(bp["pool_indexing_keywords"]) >= 3
assert "will_click_potential_ctr" in bp["reaction_model_807s"]
assert "expected_watch_time_per_impression" in bp["reaction_model_807s"]
assert "will_like_satisfaction" in bp["reaction_model_807s"]
assert "<20m" in bp["reaction_model_807s"]["recency_and_time_budget_fit"]
assert "@growthclips" in bp["search_ranking_pillars"]["channel_history_discipline"]
assert "Step 4" in bp["exploration_and_recalibration_note"]
assert len(pkg_long["thumbnail_ab_variants"]) == 3
assert "promise" in pkg_long["hook_4ps"]

pkg_deep = youtube_packaging_suite.generate_youtube_package(
    title="Deep Dive Into Algorithm Suggestion Pools",
    guest_name="Nikhil",
    guest_role="Researcher",
    topic="YouTube Suggestion Tab",
    duration_sec=2400.0,
    is_short=False,
    destination_channel="@deepclips",
)
assert ">20m" in pkg_deep["algorithm_prediction_blueprint"]["reaction_model_807s"]["recency_and_time_budget_fit"]

strong = dynamic_podcast_pipeline._compute_clip_packaging_score(
    "Why do 99 percent of creators misunderstand the algorithm? Here is the brutal truth you must never ignore.",
    dur_sec=34.0,
    has_chapter_title=True,
    is_short=True,
)
weak = dynamic_podcast_pipeline._compute_clip_packaging_score(
    "um yeah like actually we talked about stuff",
    dur_sec=12.0,
    has_chapter_title=False,
    is_short=True,
)
assert strong["score"] > weak["score"], f"Expected strong ({strong}) > weak ({weak})"
assert strong["hook"] > weak["hook"]

print(json.dumps({
    "vph_active": v1["vph"],
    "vph_stale": v2["vph"],
    "pool_keywords": bp["pool_indexing_keywords"],
    "strong_vrs": strong["score"],
    "weak_vrs": weak["score"]
}))
`;

const out = execFileSync(pyBin, ['-c', pyCheck], { encoding: 'utf-8' });
const parsed = JSON.parse(out.trim().split('\n').pop());
assert.strictEqual(parsed.vph_active, 500);
assert.strictEqual(parsed.vph_stale, 5);
assert.ok(parsed.strong_vrs > parsed.weak_vrs);
console.log(`  ✓ PASS: Python channel_fetcher VPH (${parsed.vph_active} vs ${parsed.vph_stale}), packaging suite & pipeline scorer`);

const researchDoc = fs.readFileSync(path.join(root, 'docs/research/BEYONDNIKHIL_YOUTUBE_ALGORITHM_METHODOLOGY.md'), 'utf-8');
assert.ok(researchDoc.includes('huHFNReVll8'));
assert.ok(researchDoc.includes('807'));
assert.ok(researchDoc.includes('VPH'));

const ingestView = fs.readFileSync(path.join(root, 'apps/web/src/components/studio/CreatorsIngestView.tsx'), 'utf-8');
assert.ok(ingestView.includes('active_vph_breakouts'));
assert.ok(ingestView.includes('VPH'));

const inspector = fs.readFileSync(path.join(root, 'apps/web/src/components/studio/InspectorDeck.tsx'), 'utf-8');
assert.ok(inspector.includes('YouTube Algorithm Fit'));
assert.ok(inspector.includes('expected_watch_time_per_impression'));

console.log('  ✓ PASS: Research docs, War Map VPH UI & Inspector Algorithm Fit panel present cleanly');
console.log('  Summary: All algorithm & VPH verification assertions passed.');

