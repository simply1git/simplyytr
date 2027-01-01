# Next Actions (Upload-Ready Operator Guide)

All **Phases 1–4** of the approved `$0.00/mo` Multi-Channel Master Plan are implemented, tested (**25/25 passing**), and ready for uploading videos to your YouTube channel(s).

## Upload Ready Videos Right Now
- **Option 1 — Phone / Telegram 1-Tap (`@SimplyytrStudio_bot`):**
  Open the Mini App (`https://simplyytr-tma.etlabcode.workers.dev`) → Videos → Download MP4 → Copy YouTube Pack → Upload in YouTube app → Mark Uploaded.
- **Option 2 — Desktop Assisted Browser Helper (zero stealth):**
  ```powershell
  node scripts/publish_desktop.mjs --list
  node scripts/publish_desktop.mjs --video-id=vid_job_1798796714211 --mode=browser
  ```
- **Option 3 — Desktop Headless Official YouTube Data API v3 CLI:**
  ```powershell
  $env:YOUTUBE_ACCESS_TOKEN = "<your-oauth-access-token>"
  node scripts/publish_desktop.mjs --video-id=vid_job_1798796714211 --mode=api --privacy=private
  ```

## Recommended Manual Security & Automation Finalization
1. Rotate `TELEGRAM_BOT_TOKEN` (`@BotFather` `/revoke`) and `GEMINI_API_KEY` (Google AI Studio) previously shared in chat; update with `npx wrangler secret put`.
2. In Kaggle UI (`etlabcode/simplyytr-render-worker`), enable the free daily **Schedule** (CPU mode, `enable_gpu: false`).
3. In Mini App → Creators → RSS, add tracked `UC...` channel IDs for each creator.
4. When ready to lock all mutating `POST /api/*` routes, set `REQUIRE_OPERATOR_AUTH = "1"` in `cloudflare-tg-app/wrangler.toml` (and optionally `AUTO_PRUNE_UPLOADED = "1"` to auto-delete `UPLOADED` videos older than 7 days).
