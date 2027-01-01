# Current State
status: ALL_PHASES_1_TO_4_COMPLETE_READY_TO_UPLOAD
current_phase: PRODUCTION_READY_FOR_CHANNEL_UPLOADS
current_task: phases-1-to-4-deployed-and-verified-25-of-25-tests-green
last_verified_pipeline: "v5.2 25/25 tests pass locally; Phase 1 proof Short vid_job_1798796714211 live on R2 (7.46 MB); Phase 2 HyperFrames templates + CI workflow; Phase 3 compliant cloner + desktop publisher CLI; Phase 4 bandit persistence, auto-prune, optional operator auth lock & Gemini diagnostics"
active_branch: "main"
backup_branch: "archive-v2 (6990e5f)"
legacy_autonomy_branch: "adr-12-opt-in-autonomy (00bfcdc, not merged)"
primary_workspace_path: "D:\\Projects\\SIMPLYYTR"
canonical_handoff_doc: "docs/HANDOFF.md"
adr: "docs/adr/ADR-013-v5.2-OPT-IN-AUTONOMY-AND-CHANNEL-MAINTENANCE.md"

live_endpoints:
  cloudflare_account: "etlabcode@gmail.com (b05a91eb15f90990158042879099b0b3)"
  worker_api: "https://simplyytr-tg-studio.etlabcode.workers.dev"
  worker_health: "https://simplyytr-tg-studio.etlabcode.workers.dev/health"
  telegram_mini_app: "https://simplyytr-tma.etlabcode.workers.dev"
  desktop_studio_os: "https://simplyytr-tma.etlabcode.workers.dev/studio.html"
  telegram_bot: "@SimplyytrStudio_bot (webhook registered; DM thread_id bug fixed)"
  d1_database: "simplyytr-studio-db (19c24bb5-b153-44f6-8e0d-610cecad647b, APAC, 8 tables)"
  r2_bucket: "simplyytr-media (Standard, 29 videos: 28 podcast clips + 1 Phase 1 multi-shot EDL proof Short)"
  kaggle_worker: "https://www.kaggle.com/code/etlabcode/simplyytr-render-worker (private, CPU scheduled mode, enable_gpu: false, Version 10 pushed)"
  kaggle_config_dataset: "https://www.kaggle.com/datasets/etlabcode/simplyytr-worker-config (private; zero UserSecretsClient dependency)"

verification_summary:
  v5_2_tests: "25/25 pass locally (0 fail)"
  phase_1_proof_short: "vid_job_1798796714211 (7,460,691 B, 1080x1920 30fps, HTTP 200 OK)"
  phase_2_hyperframes: "3 Apache 2.0 templates (science-archive, tech-ai-lab, podcast-clip) + .github/workflows/hyperframes-render.yml"
  phase_3_cloner_publisher: "cloudflare-tg-app/src/cloner.js (Mode A DNA + Mode B strict license gate) + scripts/publish_desktop.mjs (--mode=browser & --mode=api, zero stealth)"
  phase_4_hardening: "bandit_weights persistence on /api/analytics/csv, GET /api/bandit, POST /api/videos/prune-uploaded, optional AUTO_PRUNE_UPLOADED=1 cron, optional REQUIRE_OPERATOR_AUTH=1 fail-closed guard, Gemini compilerError diagnostics"
  remaining_manual:
    - "Enable daily Schedule in Kaggle UI (CPU mode; cannot be set via CLI)"
    - "Rotate TELEGRAM_BOT_TOKEN and GEMINI_API_KEY previously shared in chat"
    - "Flip REQUIRE_OPERATOR_AUTH='1' in wrangler.toml once Mini App sends initData / CLI uses Bearer PIPELINE_SECRET"
    - "Provide YOUTUBE_ACCESS_TOKEN for --mode=api or upload via --mode=browser / Telegram Copy-to-YouTube pack"
