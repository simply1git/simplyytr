# ADR-012 — Opt-In Autonomous Channel Operation (Evidence-Verified Auto-Approval)

- Status: Accepted
- Date: 2026-12-27
- Related: ADR-009 (Autonomous Editorial & Content Intelligence), ADR-011 (Unified Studio UX & Cloud 24/7 Runtime), `docs/SIMPLYYTR_2_0_FINAL_COMPLETE_SYSTEM_SPECIFICATION.md` (Staged Autonomy A–D)

## Context

The pipeline could already discover trends, build an evidence graph, run
adversarial/retention/critic gates, render locally or in the cloud, and upload
through the YouTube Data API. However, zero-human operation was blocked at
several independent points:

1. `executePeakAgenticRun()` always persisted jobs as `NEEDS_REVIEW`, even when
   every quality gate passed, so workers never leased automatically generated
   jobs. The log message claimed `SCRIPTED` while the row was `NEEDS_REVIEW`.
2. Claim verification was delegated to the LLM's own `verified: true` assertion;
   the existing SSRF-safe `sourceRetriever` (byte hashing, verbatim quote match,
   HMAC receipt) was never invoked by the orchestrator.
3. Default safety posture correctly requires human review
   (`autoPublishOnline = false`, `NEEDS_REVIEW` holds). A zero-touch mode must
   therefore be an explicit, auditable opt-in — never the default.
4. The cloud worker loop could create an unbounded stream of `NEEDS_REVIEW`
   jobs when no renderable job existed, and it required storage credentials in
   its config payload (which the worker-job API deliberately does not expose).
5. Publishing metadata omitted YouTube's altered/synthetic content disclosure,
   and analytics fabricated a `retentionScore` from scraped view counts.

## Decision

### 1. Explicit autonomy policy setting (default fail-closed)

Add `SystemSettings.autonomyMode` (String, default `"SUPERVISED"`), allowed
values:

- `SUPERVISED` (default): every generated job is persisted as `NEEDS_REVIEW`.
  Behaviour is unchanged from the original operator workflow.
- `AUTONOMOUS` (explicit opt-in): a generated job is auto-promoted to
  `SCRIPTED` **only if all of the following hold**:
  - `settings.autoPilotEnabled === true`
  - every quality gate passed (evidence graph, claim-linter, retention
    simulation, red-team adversary, critic rubric)
  - the strict content contract validates
  - at least one factual claim exists and **every** claim is verbatim-verified
    against retrieved source bytes (HMAC-signed retrieval receipt present)

Any other combination — missing LLM key, unreachable source documents,
non-verbatim quote, failed gate, invalid contract, `SUPERVISED` mode — leaves
the job in `NEEDS_REVIEW`. No claim is ever relabelled `operator_reviewed` by
automation, and no `verified: true` flag is taken from the LLM.

Auto-approved packages are sealed with `packageFingerprint`
(`computePackageFingerprint`) and validated by the existing worker-lease and
webhook fingerprint checks.

### 2. Real evidence verification in the orchestrator

New module `apps/web/src/app/api/lib/sourceGrounding.ts`:

- Resolves source documents using the ranking signal URL and/or the Wikipedia
  MediaWiki API through the existing SSRF-safe `fetchSafe` transport (DNS
  rebinding protection, bounded size/timeouts, manual redirect validation).
- Extracts readable text from HTML/JSON, hashes the raw response bytes
  (SHA-256), and only marks a claim verified when its quote (>= 15 chars)
  appears verbatim in the retrieved text.
- Mints an HMAC-SHA256 receipt bound to `receiptId + claimId + url +
  contentHash + httpStatus` using `PIPELINE_SECRET`; the existing contract
  validator independently verifies the signature.
- Claims that cannot be matched remain `verified: false` with honest status
  (`source_located` / `unverified`), `unmatched_excerpt`, `NOT_ATTEMPTED`.

`buildEvidenceGraph()` now receives the retrieved document text as grounding
context and is instructed to quote it verbatim.

### 3. Scheduling and worker reliability

- `scripts/cloud_daemon.mjs` gains a generation pass
  (`DAEMON_GENERATE_INTERVAL_MS`, default 6 h). It only calls
  `/api/pipeline/trigger` when `autoPilotEnabled` is true, `autonomyMode` is
  `AUTONOMOUS`, and no `SCRIPTED`/`RENDERING`/`READY` work is already queued.
- `.github/workflows/content_pipeline.yml` already triggers generation every
  6 h and the publish queue; with autonomous mode enabled the existing cron
  drives the full loop end to end.
- `apps/web/src/app/api/pipeline/auto-trigger/route.ts` adds a review-backlog cap
  (`MAX_PENDING_REVIEW_BACKLOG`, default 5) returning `status: "paused"` and
  `job: null` when full, and reports `job.status` in its response.
- `kaggle-worker/video_generator.py` no longer spins on 404/held jobs: it backs
  off (300 s when paused/disabled, 600 s when held for review). Storage/Pexels
  credentials are read from the worker's own environment (`R2_*`,
  `PEXELS_API_KEY`), never from the secret-free `worker-job` config payload;
  missing R2 configuration is reported to the webhook as a job error instead of
  hanging the lease in `RENDERING`.

### 4. Publishing compliance and honest analytics

- `youtubePublisher.ts` sets `status.containsSyntheticMedia: true` by default
  (overridable via options), accepts `selfDeclaredMadeForKids`, checks
  thumbnail/comment HTTP responses, and no longer claims the first comment is
  pinned (the Data API has no pin endpoint).
- Inline auto-publish in `/api/pipeline/webhook` now applies the same guards as
  `/api/cron/publish` (requires both `autoPublishOnline` and `autoPilotEnabled`,
  honors `maxUploadsPerDay`), reports failed publishes truthfully (`publishOutcome`)
  and records the error while leaving the job `READY` for scheduled retry.
- `/api/cron/analytics` no longer invents `retentionScore` from view counts and
  no longer overwrites recorded views with `0` when scraping yields no count.
  Real retention requires the YouTube Analytics API and is left unset.
- `llmClient.ts` routes `GEMINI_API_KEY` to the Gemini `generateContent` API and
  `GROQ_API_KEY` to Groq; a Gemini key is never sent to Groq.

## How to enable full autonomous operation

1. Deploy the web app with PostgreSQL, `PIPELINE_SECRET`, `GROQ_API_KEY` (or
   `GEMINI_API_KEY`), `R2_*`, `PEXELS_API_KEY`, and YouTube OAuth credentials
   (`YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`; connect a channel via
   `/api/auth/youtube` or set `YOUTUBE_REFRESH_TOKEN`).
2. Run a render worker that has the same `PIPELINE_SECRET`/`R2_*`/`PEXELS_API_KEY`
   environment (the self-hosted `npm run daemon`, a scheduled/dispatched
   `render-worker.yml` run, or a Kaggle kernel configured with those secrets via
   Kaggle Secrets).
3. Opt in explicitly through the authenticated settings API:

   ```bash
   curl -X POST "$APP_URL/api/settings" \
     -H "Authorization: Bearer $PIPELINE_SECRET" \
     -H "Content-Type: application/json" \
     -d '{"autonomyMode":"AUTONOMOUS","autoPilotEnabled":true,"autoPublishOnline":true,"maxUploadsPerDay":4}'
   ```

4. To return to operator review at any time, set `"autonomyMode":"SUPERVISED"`
   (and optionally `autoPublishOnline: false`, `autoPilotEnabled: false`).

## Consequences

- Existing operator workflow and all default safety guarantees are unchanged.
- Zero-human operation is possible only with valid external credentials and
  verifiable public source documents. If source retrieval or claim verification
  fails, the job is held for review rather than published.
- Source coverage is currently signal URL + Wikipedia; topics without a
  retrievable citable document will not auto-approve until additional
  SSRF-safe retrievers are added.
- Kaggle kernels still need R2/Pexels credentials provisioned in their own
  runtime environment; the web app never exposes secrets through `worker-job`.
- Verified by `tests/pipeline/autonomous_operation.test.mjs` (22 assertions)
  and `npm run build`.
