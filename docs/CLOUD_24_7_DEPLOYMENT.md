# SIMPLYYTR 24/7 Cloud Hosting & Unattended Publishing Guide

Run SIMPLYYTR independently of your laptop with continuous YouTube feed syncing, video rendering, R2 cloud artifact storage, and YouTube Data API v3 OAuth 2.0 scheduled uploads.

---

## Option A — Self-Hosted 24/7 Server (Oracle Always-Free ARM, Hetzner, DigitalOcean, Ubuntu VPS)

1. Clone the repository on your cloud server and run:
   ```bash
   chmod +x deploy.sh
   ./deploy.sh
   ```
2. This starts three resilient Docker services via [`docker-compose.yml`](../docker-compose.yml):
   - **`postgres`** (`postgres:16-alpine`) — durable queue & settings database
   - **`web`** (`Dockerfile` production Next.js + Python 3.11 + FFmpeg + Whisper + `yt-dlp`) — Studio UI + API on port `3000`
   - **`worker`** (`npm run daemon` -> [`scripts/cloud_daemon.mjs`](../scripts/cloud_daemon.mjs)) — 24/7 background loop handling:
     - Rendering queued `SCRIPTED` jobs
     - Polling connected Creator YouTube channels (`collect_channel_data`)
     - Triggering scheduled uploads (`POST /api/cron/publish`, guarded by `autoPublishOnline` & `maxUploadsPerDay`)
     - Syncing YouTube analytics (`GET /api/cron/analytics`)

---

## Option B — Managed PaaS / Zero-Maintenance Stack (Railway / Render / Fly.io + Supabase + Cloudflare R2)

1. Provision PostgreSQL on **Supabase** (or Railway Postgres) and set `DATABASE_URL` + `DIRECT_URL`.
2. Deploy the root [`Dockerfile`](../Dockerfile) as your **Web service** (`PORT=3000`, healthcheck `/api/health`) and optionally run a second worker instance overriding the command to `npm run daemon`.
3. Configure optional **Cloudflare R2** env vars (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`) so every queued clip automatically uploads MP4 + thumbnail to R2 (`r2Storage.ts`) instead of depending on local disk.

---

## Connecting YouTube OAuth 2.0 for 24/7 Automatic Uploads

Standard `YOUTUBE_ACCESS_TOKEN` values expire after **1 hour**. For continuous 24/7 uploads:

1. In Google Cloud Console, enable **YouTube Data API v3** and create an **OAuth 2.0 Web Application** client.
2. Add Authorized Redirect URI:
   ```text
   https://YOUR_PUBLIC_DOMAIN/api/auth/youtube/callback
   ```
   (Or `http://localhost:3000/api/auth/youtube/callback` when testing locally.)
3. Set in your server environment:
   ```ini
   APP_PUBLIC_URL="https://YOUR_PUBLIC_DOMAIN"
   YOUTUBE_CLIENT_ID="..."
   YOUTUBE_CLIENT_SECRET="..."
   ```
4. Open Studio -> **System & Compliance -> Engine Settings** (or visit `/api/auth/youtube`) and click **Connect YouTube Channel (OAuth 2.0)**.
5. Google returns an offline `refresh_token`, stored in PostgreSQL `Channel`. [`youtubePublisher.ts`](../apps/web/src/app/api/lib/youtubePublisher.ts) automatically exchanges it for fresh upload tokens on every 24/7 upload.

---

## Enabling 24/7 Auto-Publishing Safely

- By default, `SystemSettings.autoPublishOnline` is **`false`** (audit-first safety).
- Queued clips sit safely in **`READY`** status inside PostgreSQL (`RenderJob`).
- When you are ready for autonomous 24/7 uploads in production, update `SystemSettings` via authenticated settings (`autoPilotEnabled: true`, `autoPublishOnline: true`, `maxUploadsPerDay: 4`). Both [`cloud_daemon.mjs`](../scripts/cloud_daemon.mjs) and `.github/workflows/content_pipeline.yml` invoke `/api/cron/publish` under strict `PIPELINE_SECRET` bearer authentication and enforce `maxUploadsPerDay`.

### Fully Autonomous (Zero-Touch) Mode — Explicit Opt-In

Auto-creation and auto-approval of new videos is gated by
`SystemSettings.autonomyMode`, which defaults to `"SUPERVISED"` (every job held
for operator review). See [ADR-012](./adr/ADR-012-OPT-IN-AUTONOMOUS-CHANNEL-OPERATION.md).

To enable zero-touch operation:

```bash
curl -X POST "$APP_URL/api/settings" \
  -H "Authorization: Bearer $PIPELINE_SECRET" \
  -H "Content-Type: application/json" \
  -d '{"autonomyMode":"AUTONOMOUS","autoPilotEnabled":true,"autoPublishOnline":true,"maxUploadsPerDay":4}'
```

In `AUTONOMOUS` mode a job is promoted to `SCRIPTED` only when all quality
gates pass, the content contract validates, and **every** factual claim is
verbatim-verified against bytes retrieved from a real source document
(HMAC-signed retrieval receipt). Everything else remains in `NEEDS_REVIEW`.

Workers (`cloud_daemon.mjs`, Kaggle/GitHub `video_generator.py`) must have
`PIPELINE_SECRET`, `R2_*`, and `PEXELS_API_KEY` in their own environment; these
secrets are never returned by `/api/pipeline/worker-job`. External LLM key
(`GROQ_API_KEY` or `GEMINI_API_KEY`) and YouTube OAuth refresh credentials are
required for end-to-end uploads. Uploads include YouTube's
`containsSyntheticMedia` disclosure.
