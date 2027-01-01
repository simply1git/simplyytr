# Engineering Lessons

## L-0007: Bounded Work Creation for Autonomous Loops
- **Observation:** When the Kaggle worker received HTTP 404 from `worker-job` (no leased job), it called `auto-trigger` and immediately re-polled, creating an unbounded stream of `NEEDS_REVIEW` jobs every ~30s whenever autopilot was on but jobs were held for review.
- **Evidence:** `kaggle-worker/video_generator.py` 404→auto-trigger loop pre-ADR-012; unbounded `NEEDS_REVIEW` growth path documented in the Phase-29 audit.
- **Status:** PROMOTED (2026-12-27)
- **Guideline:** Any loop where an agent both creates and consumes work must have a creation cap (here `MAX_PENDING_REVIEW_BACKLOG`) plus exponential/stepped backoff on "nothing renderable", or it will flood the database and burn LLM credits on held work.

## L-0008: Never Derive Engagement Metrics From Proxy Numbers
- **Observation:** `/api/cron/analytics` computed `retentionScore` from scraped view counts and overwrote recorded views with 0 when scraping failed — fabricated analytics presented as real.
- **Evidence:** `apps/web/src/app/api/cron/analytics/route.ts` pre-ADR-012 (`retentionScore = views/1000...`, `views: currentViews` on miss).
- **Status:** PROMOTED (2026-12-27)
- **Guideline:** Each metric must come from its own authoritative source (retention needs the YouTube Analytics API `averageViewPercentage`); scrape misses must never overwrite previously recorded values; absent data stays absent.

## L-0001: Inspect All Tracked Storage Directories
- **Observation:** `.gitignore` contained `storage/chrome_profile/` instead of `apps/storage/chrome_profile/` or `**/chrome_profile/**`, allowing an entire user profile to be committed into Git without developer realization.
- **Evidence:** 500+ files tracked in `apps/storage/chrome_profile/` under commit `f3d038d`.
- **Status:** PROMOTED (2026-10-09)
- **Guideline:** Always use recursive wildcards (`**/pattern/**`) in root `.gitignore` for security-sensitive local directories.

## L-0002: Check Build Compilability Before Trusting Architecture Docs
- **Observation:** The repository README advertised an advanced SOTA platform, but `apps/backend` could not compile due to a missing import (`puppeteerUploader.ts`).
- **Evidence:** `import { uploadViaPuppeteer } from '../services/puppeteerUploader'` in `publish.ts` and `youtubePublisher.ts` where the target file does not exist.
- **Status:** PROMOTED (2026-10-09)
- **Guideline:** Run static analysis and type checks across all packages during initial forensics before accepting documentation claims.
