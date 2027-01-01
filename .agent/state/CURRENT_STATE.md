# Current State
status: SIMPLYYTR_5_2_FULL_STACK_LIVE_CLOUDFLARE_TELEGRAM_KAGGLE
current_phase: PHASE_32_KAGGLE_T4X2_LIVE_AND_CI_GREEN
current_task: kaggle-v6-upgraded-visuals-and-dm-thread-fix-deployed
last_verified_pipeline: "v5.2 21/21 tests pass locally and on GitHub Actions CI; ADR-013 deployed live; Kaggle T4x2 worker verified end-to-end (30 videos in R2/D1)"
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
  d1_database: "simplyytr-studio-db (19c24bb5-b153-44f6-8e0d-610cecad647b, APAC, 8 tables, ~0.18 MB)"
  r2_bucket: "simplyytr-media (Standard, 30 videos + 30 thumbnails, ~1.02 GB)"
  kaggle_worker: "https://www.kaggle.com/code/etlabcode/simplyytr-render-worker (private, dual Tesla T4)"
  kaggle_config_dataset: "https://www.kaggle.com/datasets/etlabcode/simplyytr-worker-config (private; zero UserSecretsClient dependency)"

verification_summary:
  v5_2_tests: "21/21 pass locally and on GitHub Actions CI (ffmpeg + fonts-dejavu-core installed on ubuntu-latest)"
  kaggle_end_to_end: "Version 5 rendered 2 real queued jobs on dual Tesla T4, uploaded MP4+JPG to R2 via Worker proxy (HTTP 200), registered both in D1 (28 -> 30 videos), and exited cleanly when queue emptied"
  visual_upgrade_v6: "Kaggle notebook upgraded to kinetic word-highlighted faster-whisper ASS captions, cleared PD/CC0/CC-BY Wikimedia Ken Burns backdrop (or dynamic studio grid), and animated progress bar"
  secrets_configured: "TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, TELEGRAM_WEBHOOK_SECRET, PIPELINE_SECRET (rotated into Worker + private Kaggle dataset), TELEGRAM_OPERATOR_CHAT_ID"
  remaining_optional:
    - "Enable daily Schedule in Kaggle UI (cannot be set via Kaggle CLI)"
    - "Add tracked UC... rss_feed_ids per creator in Mini App -> Creators -> RSS"
    - "Rotate TELEGRAM_BOT_TOKEN and GEMINI_API_KEY previously shared in chat"
    - "Keep autonomy SUPERVISED until ready to opt into AUTONOMOUS"
    - "Direct YouTube Data API auto-upload remains intentionally off (phone-first Copy-to-YouTube delivery)"
