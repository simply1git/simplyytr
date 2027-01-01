# Next Actions

1. **Rotate Credentials Exposed in Chat:**
   - Rotate `TELEGRAM_BOT_TOKEN` (`@BotFather` `/revoke`) and `GEMINI_API_KEY` (Google AI Studio), then update via `npx wrangler secret put` inside `cloudflare-tg-app/` (and re-run Telegram `setWebhook` if bot token changes).
   - Complete remaining historical rotations per [`docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md`](../../docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md) before switching GitHub visibility to Public.
2. **Finish Telegram Operator Setup:**
   - Tap **Start** in `@SimplyytrStudio_bot` once so cron/render alerts can DM `TELEGRAM_OPERATOR_CHAT_ID`.
   - Paste `https://simplyytr-tma.etlabcode.workers.dev` into `@BotFather` → `/newapp` if not already linked.
3. **Start Publishing Ready Videos (Available Now):**
   - Review `VERIFY_RIGHTS` on each clip in the **Videos** tab, download MP4, tap **Copy YT Pack**, upload via YouTube Studio, and mark `UPLOADED` with the YouTube URL.
4. **Automate Cloud Rendering & RSS Discovery:**
   - Deploy `apps/worker/src/serverless/modal_worker.py` and set `MODAL_WEBHOOK_URL` on `simplyytr-tg-studio`.
   - Wire `scheduled()` in `cloudflare-tg-app/src/worker.js` to scan `creators.rss_feed_ids` into D1 `outliers` and persist `/api/analytics/csv` results into `bandit_weights`.
   - Tighten auth on `POST /api/*` routes (require verified `X-Telegram-Init-Data` matching operator ID or bearer token) before exposing publicly.
5. **Decide the fate of the legacy-pipeline ADR-12 autonomy work (branch `adr-12-opt-in-autonomy`):**
   - Option A: Port the fail-closed autonomy concepts into v5.2 (D1 `system_state` already has a global Pause/Resume kill-switch; add an explicit `autonomyMode`, verbatim claim verification before any automated publish, bounded queue creation).
   - Option B: Keep v5.2 in the human-in-the-loop Copy-to-YouTube mode and leave the branch as a reference implementation.
   - Reference: `adr-12-opt-in-autonomy:docs/adr/ADR-012-OPT-IN-AUTONOMOUS-CHANNEL-OPERATION.md`.
6. **See full AI handoff:** [`docs/HANDOFF.md`](../../docs/HANDOFF.md).
