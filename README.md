# SIMPLYYTR 3.0 — Compliant Long-Form + Shorts Funnel YouTube Operations Platform

A complete architectural rebuild of `simply1git/simplyytr` that eliminates split-brain duplication, fixes all security/auth/compliance/Docker bugs, removes obsolete Puppeteer scraping, and introduces **Long-Form Pillar → Short-Form Funnel** growth, **Autonomous Channel Blueprinting**, **Real YouTube Analytics v2 + Thompson Sampling**, and a **Telegram Mini App + Channel Cross-Post Hub**.

## What Changed From v2 -> 3.0

- **Single Source of Truth (`packages/core`):** Eliminated duplicate diverged services between `apps/backend` and `apps/web`.
- **Real Security & Auth:** Implemented scrypt operator login + signed HttpOnly session cookies, Telegram Mini App `initData` HMAC-SHA256 auth, CSRF protection, and AES-256-GCM encryption at rest for YouTube OAuth tokens.
- **Zero Blocking HTTP Routes:** Replaced `execFileSync()` in Next.js API routes with an atomic async job queue consumed by `apps/worker`.
- **Fixed Docker Deployment:** Separated immutable code (`/app`) from mutable media volumes (`/app/data`) so updates are never shadowed by stale named volumes.
- **No Puppeteer Uploader:** Uses official YouTube Data API v3 streaming chunked Resumable Uploads (8 MiB chunks, zero OOM), sets `status.containsSyntheticMedia`, and tracks the dedicated 100-uploads/day `QuotaLedger`.
- **Real Analytics & Learning:** Replaced public `/shorts/` HTML scraping with official YouTube Analytics API v2 (`reports.query`) feeding a real Beta-Bernoulli Thompson Sampling bandit optimizing `averageViewPercentage` and subscriber conversion.
- **Hub-and-Spoke Strategy:** Builds 8–20 min mid-roll eligible Long-Form Pillars + 3–5 derivative Short-Form Funnel Clips with Related Video links, FTC-compliant disclosures, and Telegram Channel cross-posts (capturing Telegram's Dec 2026 algorithmic "For You" feed).
- **Autonomous Channel Blueprinting:** Researches high-RPM niches, generates brand kits, SEO descriptions, pillar series, and 90-day YPP roadmaps, then guides a 60-second Brand Account + OAuth handoff (respecting YouTube's rule against automated account creation).

## Quick Start

```bash
cp .env.example .env
# Fill in secrets, DATABASE_URL, YOUTUBE_CLIENT_ID/SECRET, and TELEGRAM_BOT_TOKEN

npm test
npm run test:python
docker compose up --build -d
```
