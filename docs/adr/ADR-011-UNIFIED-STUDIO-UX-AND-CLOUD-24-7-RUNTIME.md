# ADR-011: Unified Studio UX Sync, Optional R2 Storage & 24/7 Cloud Runtime

**Date:** 2026-11-25
**Status:** Accepted

## Context
Two operational gaps remained after SIMPLYYTR 3.2:
1. **UI/UX State Coupling & Density:** Switching an episode did not sync the active Creator profile (`handleSwitchEpisode`), adjacent clips from the same podcast chapter rendered with nearly identical card labels without hook quotes or timestamps, the `Publish` inspector stacked 8 vertical sections inside a narrow `390–430px` drawer, and `Creators & Ingest` combined creator feeds, War Map scouting, and ingestion into a single long scroll page.
2. **Laptop Dependency for 24/7 Cloud Operation & Publishing:** The root `Dockerfile` and `docker-compose.yml` still targeted development mode (`npm run dev`) with legacy SQLite references (`dev.db`) and lacked the Python/FFmpeg/Whisper/yt-dlp runtime; `apps/web/src/app/api/pipeline/podcast/route.ts` used Windows-specific Python/search paths and shell-concatenated `execSync`; `youtubePublisher.ts` relied solely on short-lived 1-hour `YOUTUBE_ACCESS_TOKEN` values and `fetch(httpUrl)` (failing on relative `/api/pipeline/podcast/media` paths); and no unattended `/api/cron/publish` or 24/7 daemon runner existed.

## Decision
1. **Studio UI/UX Improvements (`apps/web/src/components/studio/*`, `apps/web/src/app/page.tsx`, `apps/web/src/app/api/pipeline/podcast/route.ts`):**
   - Bidirectional Creator ↔ Episode synchronization (`switch_episode` updates `active_channel_id`; `set_channel` selects the creator's latest episode when available) with live MP4 stat sizes, `opening_quote`, and `timecode_label` on clip cards.
   - 3-pill sub-navigation inside `InspectorDeck` (`Titles & Chapters`, `Thumbs & 4 P's`, `SEO & Socials`) and 3-tab workflow in `CreatorsIngestView` (`Creators & Feeds`, `War Map Scout`, `Direct Ingest`).
   - Added 24/7 Cloud & YouTube OAuth Readiness visibility inside `SystemComplianceLab`.
2. **Optional Cloud Object Storage (`apps/web/src/app/api/lib/r2Storage.ts`):**
   - Wired `@aws-sdk/client-s3` for optional Cloudflare R2 uploads inside `queue_for_audit`; cleanly degrades to local/VPS volume serving when `R2_*` credentials are absent or placeholders.
3. **24/7 YouTube OAuth Refresh & Local/Cloud Media Publishing (`apps/web/src/app/api/lib/youtubePublisher.ts`, `/api/auth/youtube/*`):**
   - Added automatic OAuth 2.0 `refresh_token -> access_token` renewal using `YOUTUBE_REFRESH_TOKEN` or PostgreSQL `Channel.refreshToken` so unattended uploads never fail on 1-hour token expiration.
   - Added `/api/auth/youtube` and CSRF state-validated `/api/auth/youtube/callback` to connect YouTube channels via standard OAuth 2.0 web flow.
   - Added sandboxed `loadMediaBuffer()` resolving HTTPS URLs, `/api/pipeline/podcast/media?...`, and `/api/media/...` with strict filename regex & `realpathSync` confinement.
4. **24/7 Cloud Runtime & Daemon (`/api/health`, `/api/cron/publish`, `scripts/cloud_daemon.mjs`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/content_pipeline.yml`):**
   - Converted `Dockerfile` to production Node 20 + Python 3.11 + FFmpeg + Whisper + `yt-dlp` running `next start` with `/api/health` check, and configured `docker-compose.yml` with `postgres`, `web`, and `worker` (`npm run daemon`).
   - Added `verifyAuth`-protected `/api/cron/publish` enforcing `SystemSettings.autoPublishOnline` (remaining `false` by default) and `maxUploadsPerDay` quotas.

## Consequences
- Operators can run the full Studio, Creator feed sync, Whisper curation, and YouTube upload queue 24/7 on Docker / Linux VPS (`./deploy.sh`) or split cloud (Railway/Render + Supabase + Cloudflare R2) completely independent of their laptop.
- All fail-closed security invariants (`autoPublishOnline = false` default, `verifyAuth` on privileged routes, zero tracked secrets) and replaceable local-first defaults remain preserved.
