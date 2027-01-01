# Next Actions

1. **Deploy ADR-013 v5.2 autonomy (requires Cloudflare credentials on operator machine):**
   ```powershell
   Set-Location 'D:\Projects\openyoutube\cloudflare-tg-app'
   npx wrangler d1 execute simplyytr-studio-db --remote --file=./schema.sql --yes
   npx wrangler deploy
   npx wrangler deploy -c wrangler.miniapp.toml
   ```
   Verify `GET /health` returns `autonomyMode: "SUPERVISED"`, then set tracked `UC...` channel IDs in Mini App -> Creators -> RSS (or `POST /api/creators/rss`), run a supervised manual pass (`POST /api/autonomy/run` or Telegram `/maintain`), confirm D1 `outliers` + Telegram outlier alert.
2. **Opt into autonomous maintenance when ready:**
   - Confirm Worker secrets `GEMINI_API_KEY` and `PIPELINE_SECRET` are set (both needed for grounded scripts + HMAC receipts).
   - Mini App -> More -> Autonomy -> Autonomous (or Telegram `/autonomy autonomous`).
   - Watch `content_packages` (NEEDS_REVIEW vs QUEUED) and respect backlog caps `MAX_PENDING_JOBS=5`, `MAX_PENDING_REVIEW_PACKAGES=10`, `MAX_AUTONOMY_PACKAGES_PER_RUN=2`.
   - Keep `/pause` as the immediate kill switch; switch back to Supervised any time.
3. **Connect GPU rendering (`MODAL_WEBHOOK_URL`, optional):**
   - Deploy `apps/worker/src/serverless/modal_worker.py` on Modal (or Kaggle path), set `MODAL_WEBHOOK_URL` secret, verify `QUEUED_NO_GPU -> DISPATCHED -> DONE`, R2 media key, `/api/webhook/render-complete` creating READY video row + Telegram export pack.
4. **Rotate Credentials Exposed in Chat (still pending):**
   - Rotate `TELEGRAM_BOT_TOKEN` (`@BotFather` `/revoke`) and `GEMINI_API_KEY` (Google AI Studio), update with `npx wrangler secret put`; re-run Telegram `setWebhook` if token changes.
   - Complete remaining historical rotations per `docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md`.
5. **Publish Ready Videos (available now from R2/D1):**
   - Review `VERIFY_RIGHTS` clips in Studio Videos tab, download MP4, Copy YT Pack, upload via YouTube Studio, Mark Uploaded with URL.
6. **Optional hardening / follow-ups:**
   - Require verified `X-Telegram-Init-Data` (operator ID match) or bearer token on mutating `POST /api/*` routes before publicizing Worker URL.
   - Persist `/api/analytics/csv` bandit updates into D1 `bandit_weights`.
   - Review legacy `adr-12-opt-in-autonomy` branch for archival/removal once v5.2 autonomy is verified live (currently kept untouched).
   - See full handoff: `docs/HANDOFF.md` and `docs/adr/ADR-013-v5.2-OPT-IN-AUTONOMY-AND-CHANNEL-MAINTENANCE.md`.
