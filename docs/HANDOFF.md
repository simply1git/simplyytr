# SIMPLYYTR — AI Engineering Handoff Document

> **Last updated:** 2026-12-27  
> **Repository:** `https://github.com/simply1git/simplyytr.git`  
> **Active branch:** `main` (at `fec136a`)  
> **Pre-v5.2 backup branch:** `archive-v2` (at `6990e5f` — **do not delete or overwrite**)  
> **Primary local workspace:** `D:\Projects\SIMPLYYTR` (Windows, PowerShell 5.1)

Read this document alongside [`AGENTS.md`](../AGENTS.md), [`START_HERE.md`](../START_HERE.md), and `.agent/state/` before making any edits.

> **Security:** This document intentionally contains **no secret values**. Refer to secret **names** only. Never print, commit, or write real tokens into git-tracked files.

---

## 1. Executive Summary (What Is Actually Live Right Now)

SIMPLYYTR has **two codebases** inside `main`:

1. **Active live production system — repository root (`cloudflare-tg-app/`, `apps/`, `packages/`, `tests/`, `tgcloud/`)**
   - Promoted to repo root on `main` (cleanup from 544 → 110 tracked files; ~5.7 GB of legacy local clutter removed).
   - Deployed **live** on Cloudflare Free tier under account **`etlabcode@gmail.com`** (Account ID: `b05a91eb15f90990158042879099b0b3`).
   - Zero-cost control plane: Cloudflare Workers + D1 SQLite + R2 Object Storage + Telegram Bot + Telegram Mini App.
   - **All 28 rendered MP4 clips (`1,045.7 MB`) + 28 thumbnails** are uploaded to R2 and indexed in D1 with Copy-to-YouTube metadata packs (5 A/B titles, description + chapters, tags, hashtags).
   - **All 20/20 tests pass** from repo root (`npm test`).
   - **Opt-in autonomy (ADR-013)** implemented and covered by tests: `SUPERVISED` default; hourly RSS scan; verbatim-verified grounded packages only in `AUTONOMOUS`; backlog caps; render-complete registers a READY video + Telegram export pack. Lives in `cloudflare-tg-app/src/autonomy.js` + `packages/core/src/sourceGrounding.mjs`. **Pending deploy** (needs Cloudflare credentials): run `schema.sql` (adds `content_packages`) and `wrangler deploy`.
   - Currently operates in **phone-first 1-tap Copy-to-YouTube mode** (watch inline → Download MP4 / Send to TG Chat → Copy YT Pack → upload in YouTube Studio app → Mark Uploaded).

2. **Legacy v2.0 / v3.5 codebase — archived on `origin/archive-v2` (`6990e5f`)**
   - Preserved intact and permanently accessible via `git checkout archive-v2` (do not delete or overwrite `archive-v2`).
   - Git history was scrubbed with `git-filter-repo` (`0` tracked secrets across all historical commits).

---

## 2. Live Cloud Infrastructure & URLs

| Component | Name / ID | Live URL / Detail | Verified Status |
|---|---|---|---|
| **Cloudflare Account** | `etlabcode@gmail.com` (`b05a91eb15f90990158042879099b0b3`) | Existing unrelated buckets `cogallery-photos`, `youtubbot-assets` left untouched | Active |
| **API & Bot Worker** | `simplyytr-tg-studio` | `https://simplyytr-tg-studio.etlabcode.workers.dev` | Live (`HTTP 200` on `/health`) |
| **Worker Health** | `/health` | Returns `{"status":"ok","service":"simplyytr-tg-studio","compute":"MODAL_L4","modalConfigured":false,"r2Bound":true,"d1Bound":true}` | Verified |
| **Worker Crons** | `wrangler.toml` `[triggers]` | `0 * * * *` (hourly RSS scan tick), `0 2 * * *` (daily GPU batch heartbeat) | Deployed |
| **Telegram Mini App** | `simplyytr-tma` (`wrangler.miniapp.toml`) | `https://simplyytr-tma.etlabcode.workers.dev` | Live (`HTTP 200`, `text/html`) |
| **Desktop Studio OS** | Static asset in `miniapp/studio.html` | `https://simplyytr-tma.etlabcode.workers.dev/studio.html` (redirects `307` → `/studio`) | Live |
| **D1 Database** | `simplyytr-studio-db` (`19c24bb5-b153-44f6-8e0d-610cecad647b`, `APAC`) | Binding: `env.DB`, `7` tables (incl. `system_state`), `~0.15 MB` | Live |
| **R2 Bucket** | `simplyytr-media` (`Standard`) | Binding: `env.MEDIA_BUCKET`, `30` videos (`28` podcast clips + `2` Kaggle renders, `~1.02 GB`) | Verified (`HTTP 200`, Range `206`) |
| **Kaggle GPU Worker** | `etlabcode/simplyytr-render-worker` | Private dual `Tesla T4`, loads config from private dataset `etlabcode/simplyytr-worker-config` | Verified (`KernelWorkerStatus.COMPLETE`) |
| **Telegram Bot** | `@SimplyytrStudio_bot` (`id: 9171505918`) | Webhook: `https://simplyytr-tg-studio.etlabcode.workers.dev/telegram/webhook` | Registered (`ok: true`) |
| **Operator Chat ID** | `@SAMARTHA_HM` | Numeric ID configured as Worker secret `TELEGRAM_OPERATOR_CHAT_ID` | Set (user must tap `/start` once to unlock DMs) |

### Note on Abandoned Earlier Cloudflare Account
An earlier Wrangler login created an unused D1 DB (`2e896c8b-f882-4ee0-85c0-6dee0b0c8172`) on a different account (`951f718fe8d5649ad03ab6c7272ad620`) where R2 was not enabled (`code: 10042`). The workspace was logged out of that account and `wrangler.toml` points exclusively to `etlabcode@gmail.com` (`19c24bb5-b153-44f6-8e0d-610cecad647b`).

### Secrets Configured on `simplyytr-tg-studio` (via `npx wrangler secret put`)
- `TELEGRAM_BOT_TOKEN` — **configured** *(rotate recommended — previously pasted in chat)*
- `GEMINI_API_KEY` — **configured** *(rotate recommended — previously pasted in chat)*
- `TELEGRAM_WEBHOOK_SECRET` — **configured** (64-char hex, generated locally, matches `setWebhook` `secret_token`)
- `PIPELINE_SECRET` — **configured** (64-char hex, generated locally, protects `/api/webhook/render-complete`)
- `TELEGRAM_OPERATOR_CHAT_ID` — **configured** (numeric personal Telegram user ID)
- `MODAL_WEBHOOK_URL` — **NOT SET** (optional; required only for cloud GPU rendering of *new* jobs)

---

## 3. Repository & Architecture Map

```text
D:\Projects\SIMPLYYTR\
├── AGENTS.md                           # Mandatory rules for all AI agents
├── README.md                           # v5.2 overview
├── package.json                        # Runs 17-test suite (`npm test`)
├── tests/run_all.mjs                   # All 17 automated tests (Node + Python + FFmpeg + Worker)
├── scripts/verify_no_secrets.js        # Credential Guard — run before EVERY commit
├── docs/
│   ├── HANDOFF.md                      # THIS FILE
│   └── build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md
├── .agent/state/                       # Durable checkpoint memory (keep updated)
├── packages/core/src/                  # Shared engines (thumbnailRenderer, complianceGate, etc.)
├── apps/
│   ├── web/public/studio-os.html       # Full 1,190-line Studio OS (copied to miniapp/studio.html)
│   └── worker/src/
│       ├── media/render_engine.py      # FFmpeg 16:9 / 9:16 / clip_bounty renderer
│       └── serverless/
│           ├── modal_worker.py         # Optional Modal L4 GPU worker (not deployed yet)
│           └── kaggle_render_worker.ipynb # Optional Kaggle T4x2 fallback
├── tgcloud/                            # tgcloud config
└── cloudflare-tg-app/                  # ★ LIVE CLOUDFLARE DEPLOYMENT
    ├── wrangler.toml                   # API Worker (`simplyytr-tg-studio`) config
    ├── wrangler.miniapp.toml           # Static Mini App (`simplyytr-tma`) config
    ├── schema.sql                      # D1 schema (8 tables incl. system_state + content_packages)
    ├── src/worker.js                   # Zero-dep Worker API, Bot webhook, R2 streaming, Autonomy + RSS Cron
    ├── miniapp/
    │   ├── index.html                  # 5-tab mobile Telegram Mini App UI
    │   └── studio.html                 # Full desktop Studio OS copy
    └── scripts/
        └── sync_episodes_to_r2.mjs     # Uploads MP4s/thumbs to R2 & seeds D1 (`--start=N`, `--sql-only`)
```

---

## 4. What Works vs. Seed Data vs. Not Wired Yet

### Live & Verified
- **Telegram Mini App (`miniapp/index.html`) — 5 tabs:**
  1. **Videos** (default): Summary KPIs (`Ready`, `Uploaded`, `R2 Media GB`), filters (`All`, `Ready`, `Shorts 9:16`, `Long 16:9`, `Uploaded`, Episode dropdown), lazy-mounted inline `<video controls playsinline>` with **HTTP `206 Partial Content` Range streaming**, **Download MP4**, **Copy YT Pack** modal (primary + 4 A/B titles, description & chapters, tags, hashtags, direct link), **Send to TG Chat**, and **Mark Uploaded** (persists `youtube_status` + optional `youtube_url` in D1).
  2. **Render**: Real D1 `render_jobs` queue + Quick Render creation form (honestly displays `Queue-Only Mode` while `MODAL_WEBHOOK_URL` is unset).
  3. **Creators**: Real D1 roster with **+ Add Creator** (`POST /api/creators/create`) and **Pause/Resume** (`POST /api/creators/toggle`).
  4. **Outliers**: Zero-YouTube-API RSS scanner (`POST /api/outliers/scan`) accepting any `UC...` Channel ID, fetching `https://www.youtube.com/feeds/videos.xml?channel_id=...`, computing median view multiplier, and upserting into D1 `outliers`.
  5. **More**: Clipping Bounties table, live **Zero-API Studio CSV Bandit** scorer (`POST /api/analytics/csv`), and link to `/studio.html`.
- **Worker API (`src/worker.js`) routes:**
  - `GET /health` (includes `paused` state)
  - `GET /api/system/state`, `POST /api/system/toggle` (global Pause / Resume kill-switch backed by D1 `system_state`; blocks `POST /api/jobs/dispatch` with HTTP `409 PLATFORM_PAUSED` and skips `scheduled()` cron ticks)
  - `POST /api/system/autonomy` (`SUPERVISED` default | `AUTONOMOUS` opt-in), `GET /api/packages`, `POST /api/autonomy/run` (manual tick; `409 PLATFORM_PAUSED` while paused), `POST /api/creators/rss` (tracked `UC...` channel IDs)
  - `scheduled()` hourly cron: scans every running creator's `rss_feed_ids` into D1 `outliers`, alerts Telegram on new `>= 2.0x` outliers; in `AUTONOMOUS` mode also creates grounded `content_packages` and queues render jobs only when every claim is verbatim-verified (HMAC receipt) and compliance/contract gates pass; caps via `MAX_PENDING_JOBS` (5), `MAX_PENDING_REVIEW_PACKAGES` (10), `MAX_AUTONOMY_PACKAGES_PER_RUN` (2)
  - `GET | HEAD /media/<key>` (R2 streaming with `Range` → `206 Partial Content`, `?download=1` attachment header, strict key guard rejecting `..`, `\`, leading `/`, only permitting `episodes/` and `renders/`)
  - `POST /telegram/webhook` (fail-closed `X-Telegram-Bot-Api-Secret-Token` check; supports `/start`, `/videos`, `/status`, `/dispatch`, `/pause`, `/resume`)
  - `POST /api/webhook/render-complete` (fail-closed `Authorization: Bearer <PIPELINE_SECRET>`)
  - `GET /api/overview` (single boot fetch for `videos`, `jobs`, `creators`, `outliers`, `bounties`, `paused`, `compute`, `modalConfigured`)
  - `GET /api/videos`, `POST /api/videos/status`, `POST /api/videos/delete`, `POST /api/videos/delete-uploaded`, `POST /api/videos/send-to-telegram` (delete removes both D1 rows and R2 MP4/thumbnail keys)
  - `GET /api/jobs`, `POST /api/jobs/dispatch`, `POST /api/jobs/toggle` (`PAUSE`/`RESUME`), `POST /api/jobs/delete`
  - `GET /api/creators`, `POST /api/creators/create`, `POST /api/creators/toggle`, `POST /api/creators/delete`
  - `GET /api/outliers`, `POST /api/outliers/scan`
  - `POST /api/worker/claim-job`, `PUT /api/worker/upload-media`, `POST /api/worker/fail-job` (fail-closed `Authorization: Bearer <PIPELINE_SECRET>` pull queue for Kaggle T4x2 — zero R2 S3 keys needed)
  - **Telegram DM fix:** `sendTelegramMessage` sends `message_thread_id` only for forum supergroups (`-100...`), never personal DMs, so Export Pack alerts deliver cleanly (`"notified": true`)
  - **GitHub Actions CI (`.github/workflows/ci.yml`):** installs `ffmpeg` & `fonts-dejavu-core` on `ubuntu-latest` — GREEN (`21/21`)
  - `POST /api/analytics/csv`
- **R2 Media (`simplyytr-media`) — 28 final clips (`1,045.7 MB`) + 28 thumbs verified HTTP `200`:**
  - `5_steps_to_find_business_ideas_validate` (`5` Shorts + `2` Long)
  - `ex_navy_seal_who_killed_osama_bin_laden` (`5` Shorts + `2` Long)
  - `how_did_a_homeless_13_year_old_become_co` (`5` Shorts + `2` Long)
  - `sam_altman_on_ai_revolution_superintelli` (`5` Shorts + `2` Long)
  - Intermediate `*_orig.mp4`, `*_broll.mp4`, and `references/` were intentionally excluded.

### Seed / Placeholder Data (Clearly Labeled — Do Not Misrepresent)
- `creators` rows `cr_1` (`Deep Architecture`), `cr_2` (`Founder Clips Daily`), `cr_3` (`Abyssal Archive`) carry starter `views_30d` / `apv_pct` / `ctr_pct` seed values from `schema.sql` and are badged `SEED METRICS` in the UI.
- `bounties` rows `b_1`, `b_2` are starter seed campaigns labeled `(D1 Seed)` in the UI.
- All 28 imported podcast clips carry `rights_status = 'VERIFY_RIGHTS'` — operator must verify permission/transformative rights before publishing third-party footage.

### Not Configured Yet
1. **Cloud GPU rendering (`MODAL_WEBHOOK_URL`):** `apps/worker/src/serverless/modal_worker.py` is **not deployed**. Until a Modal endpoint is deployed and `MODAL_WEBHOOK_URL` is set on the Worker, `POST /api/jobs/dispatch` only records `status = 'QUEUED_NO_GPU'` in D1.
2. **Automated YouTube Data API upload:** Intentionally not enabled on the live Cloudflare Worker. Phone/desktop 1-tap Copy-to-YouTube is active (zero API quota limit, zero automation-ban risk). Direct API upload requires owner Google Cloud OAuth verification.
3. **Custom R2 CDN domain (`R2_PUBLIC_URL`):** Currently set to placeholder `https://cdn.yourdomain.com` in `wrangler.toml`; all media currently streams cleanly via the Worker `/media/*` route instead.
4. **Autonomy code pending live deploy:** the hourly RSS scan, grounded package gate, backlog caps, and render-complete video registration are implemented and tested locally (ADR-013), but the live Worker still needs `npx wrangler d1 execute simplyytr-studio-db --remote --file=./schema.sql --yes` and `npx wrangler deploy` from an environment with Cloudflare credentials. Until then the live Worker runs the previous heartbeat-only cron.
5. **Telegram `initData` enforcement:** `src/worker.js` verifies `X-Telegram-Init-Data` HMAC-SHA256 **when present**, but currently allows requests without `initData` so desktop browser preview (`/studio.html`) works. Tighten this to fail closed if locking the API down to Telegram-only operators.

---

## 5. Key Decisions & Environment Gotchas

1. **Wrangler 4.177 redirects `wrangler pages project create` to Workers Static Assets.**
   - Do **not** run `wrangler pages project create` inside `cloudflare-tg-app/` — it reads `wrangler.toml` and mistakenly deploys `src/worker.js` as a duplicate Worker with duplicate crons.
   - Always deploy the Mini App using:
     ```powershell
     Set-Location 'D:\Projects\SIMPLYYTR\cloudflare-tg-app'
     npx wrangler deploy -c wrangler.miniapp.toml
     ```
   - And deploy the API Worker using:
     ```powershell
     npx wrangler deploy
     ```
2. **Windows Python alias:** `python3.exe` hits the Microsoft Store stub (exit `9009`). `tests/run_all.mjs` now resolves `PYTHON_BIN` automatically (`python` on `win32`, `python3` elsewhere).
3. **Windows FFmpeg 9.0.2 `drawtext`:**
   - Missing `fontfile=` causes a segfault (no Fontconfig config).
   - Unescaped `%` (e.g., `'94% FAIL'`) fails unless `expansion=none:` is set.
   - Both fixes are applied in `packages/core/src/thumbnailRenderer.mjs` and `apps/worker/src/media/render_engine.py`.
4. **Windows PowerShell 5.1:** Do **not** use `&&` or `||`; use `;` and check `$LASTEXITCODE`. Use `curl.exe` (not the `curl` PowerShell alias).
5. **Telegram Bot API limits:**
   - `sendMessage` requires the **numeric** `chat_id` (not `@username` and never the bot's own ID `9171505918`).
   - Bots cannot DM a user until that user taps **Start** (`/start`) once.
   - `sendVideo` via URL works reliably only for smaller files (code caps URL video sends at `19 MB`; larger clips automatically fall back to a message + inline **Download MP4** button).
6. **R2 upload speed:** `wrangler r2 object put` uploads sequentially; `scripts/sync_episodes_to_r2.mjs` supports `--start=<1-based-index>` to resume after interruptions and `--sql-only` to refresh D1 rows without re-uploading binaries.
7. **Git hygiene:** Always run `node scripts/verify_no_secrets.js` from `D:\Projects\SIMPLYYTR` before committing.

---

## 6. Verification & Common Commands

```powershell
# 1. Run full v5.2 test suite (expected: 20/20 pass, 0 fail)
Set-Location 'D:\Projects\SIMPLYYTR'
npm test

# 2. Check live Worker & Mini App health
curl.exe -s https://simplyytr-tg-studio.etlabcode.workers.dev/health
curl.exe -s -o NUL -w "MINIAPP=%{http_code}`n" https://simplyytr-tma.etlabcode.workers.dev/

# 3. Verify R2 overview & Range streaming
node -e "(async()=>{const d=await(await fetch('https://simplyytr-tg-studio.etlabcode.workers.dev/api/overview')).json();console.log({videos:d.videos?.length,creators:d.creators?.length,bounties:d.bounties?.length,jobs:d.jobs?.length,modalConfigured:d.modalConfigured});})()"

# 4. Redeploy Worker or Mini App
Set-Location 'D:\Projects\SIMPLYYTR\cloudflare-tg-app'
npx wrangler deploy
npx wrangler deploy -c wrangler.miniapp.toml

# 5. Apply D1 schema updates (safe/idempotent CREATE TABLE IF NOT EXISTS)
npx wrangler d1 execute simplyytr-studio-db --remote --file=./schema.sql --yes

# 6. Upload future episode batches to R2 + D1 (supports --start=N and --sql-only)
node scripts/sync_episodes_to_r2.mjs <episodes-dir>

# 7. Credential guard before every git commit
Set-Location 'D:\Projects\SIMPLYYTR'
node scripts/verify_no_secrets.js
```

---

## 7. Git Commit History (Recent `main`)

- `fec136a` — `chore(v5.2): add --start resume flag to R2 episode sync script`
- `759592c` — `feat(v5.2): upgrade Telegram Mini App with R2 video streaming, YT packs, and RSS scanner`
- `2131536` — `feat(v5.2): add Cloudflare Free Worker, D1/R2 config, and Telegram Mini App`
- `6990e5f` (`archive-v2`) — `docs(security): record Git history scrub and public release checklist`

---

## 8. Recommended Next Steps (Priority Order)

1. **Owner security rotation:** Rotate `TELEGRAM_BOT_TOKEN` (via `@BotFather` `/revoke`) and `GEMINI_API_KEY` (via Google AI Studio) since both were shared in chat, then update them with `npx wrangler secret put` (and re-run Telegram `setWebhook` if bot token changes).
2. **Owner Telegram setup:** Tap **Start** in `@SimplyytrStudio_bot` once (unlocks cron/render DMs to operator chat ID) and register `https://simplyytr-tma.etlabcode.workers.dev` in `@BotFather` → `/newapp` if not already registered.
3. **Deploy autonomy (ADR-013):** from `cloudflare-tg-app/` with Cloudflare credentials run D1 schema migration (`npx wrangler d1 execute simplyytr-studio-db --remote --file=./schema.sql --yes`), deploy `npx wrangler deploy` and `npx wrangler deploy -c wrangler.miniapp.toml`. Then set tracked `UC...` channel IDs per creator in Mini App -> Creators -> RSS, keep `SUPERVISED` to verify RSS scans, and opt into `AUTONOMOUS` (Mini App More tab or Telegram `/autonomy autonomous`) when ready.
4. **Lock down `/api/*` mutation routes** (optional): Require verified `X-Telegram-Init-Data` (matching `TELEGRAM_OPERATOR_CHAT_ID`) or an operator bearer token on `POST /api/*` routes before switching GitHub to public or sharing the Worker URL widely.
5. **Connect Modal GPU Worker** (`apps/worker/src/serverless/modal_worker.py`): Deploy on Modal Starter free credits, set `MODAL_WEBHOOK_URL` secret on `simplyytr-tg-studio`, and verify end-to-end render → R2 upload → `/api/webhook/render-complete` → Telegram notification.
6. **Replace seed data with real analytics:** Import real YouTube Studio CSV exports into the **More** tab and persist `bandit_weights` updates into D1 (currently `/api/analytics/csv` scores and returns rows without writing to `bandit_weights`).
7. **Decide root repo layout (with owner approval):** Keep `simplyytr-v5.2-cloudflare-tg-live/` as a subfolder on `main`, or promote it to repo root once legacy v3.5 audit is signed off (`archive-v2` already preserves v3.5).
8. **Pre-public GitHub checklist:** Confirm historical credential rotation and GitHub Support cache purge per [`docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md`](build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md) before switching repository visibility to Public.

---

## 9. Non-Negotiable Rules (from `AGENTS.md`)

- Inspect before modifying; keep the repo buildable; test every meaningful change.
- Never commit secrets or write real tokens into git-tracked files.
- Never fabricate analytics, upload status, product claims, affiliate data, or functionality.
- Preserve rights/provenance/compliance controls (`VERIFY_RIGHTS` tags, no Content ID evasion, no stealth publishing).
- Keep providers replaceable and paid services optional.
- Do not silently delete legacy functionality; audit first.
- Update `.agent/state/` at every checkpoint.
