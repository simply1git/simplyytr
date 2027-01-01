# Next Actions

## Completed (Phase 1 Verified Live)
- Phase 1 `$0.00/mo` Multi-Shot EDL Shorts Factory is live and verified end-to-end:
  - Proof Short: `vid_job_1798796714211` (*"The Hidden Gold Vault Under Manhattan"*)
  - Size: `7,460,691 bytes` (`7.11 MB`), `1080x1920 30fps`, H.264 + AAC 48kHz stereo, `HTTP 200 OK`
  - Kaggle Worker Version 9 (`enable_gpu: false`, CPU scheduled mode): `KernelWorkerStatus.COMPLETE`
  - D1 videos count: **29** (28 podcast clips + 1 Phase 1 proof Short)
  - 22/22 tests passing locally and on GitHub Actions CI.

## Next (Approved Master Plan — Phases 2–4)
1. **Phase 2 — HyperFrames Templates + Visual Upgrade:**
   - Fix Wikimedia Commons `User-Agent` (add contact URL) + log download status codes so archival PD/CC0/CC-BY photos populate shots instead of falling back to studio cards.
   - Build 3 **HyperFrames** (Apache 2.0 HTML/CSS) templates (`science-archive`, `tech-ai-lab`, `podcast-clip`) using `.agent/skills/` (`motion-doctrine`, `cut-the-curve`, `captions-overlay`).
   - Add `.github/workflows/hyperframes-render.yml` for `$0.00/mo` CI rendering.
2. **Phase 3 — Compliant Outlier Cloner & Desktop Publisher:**
   - Build `cloudflare-tg-app/src/cloner.js` (Mode A Outlier DNA Extractor + Mode B Authorized/CC-BY/Bounty downloader with strict license gate).
   - Build `scripts/publish_desktop.mjs` (`--mode=api` headless YouTube Data API v3 CLI and `--mode=browser` assisted `studio.youtube.com` helper; zero stealth).
3. **Phase 4 — Hardening & Learning Loop:**
   - Investigate why `GEMINI_API_KEY` fell back to `DETERMINISTIC_FALLBACK` in `edlCompiler.js`.
   - Persist `/api/analytics/csv` → D1 `bandit_weights`.
   - Add `auto_prune_uploaded` (>7d) cron cleanup.
   - Lock mutating `POST /api/*` routes with verified `X-Telegram-Init-Data` operator check or `Bearer PIPELINE_SECRET`.
4. **Operator Security / Setup Items (Manual):**
   - Enable daily Schedule in Kaggle UI (CPU mode; cannot be set via CLI).
   - Rotate `TELEGRAM_BOT_TOKEN` (`@BotFather` `/revoke`) and `GEMINI_API_KEY` (Google AI Studio) previously shared in chat.
   - Add tracked `UC...` channel IDs per creator in Mini App → Creators → RSS.
