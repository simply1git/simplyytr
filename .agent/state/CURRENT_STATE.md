# Current State
status: PHASE_1_MULTI_SHOT_EDL_VERIFIED_LIVE
current_phase: PHASE_1_COMPLETE_READY_FOR_PHASE_2_HYPERFRAMES
current_task: phase-1-proof-short-verified-live-on-r2-and-d1
last_verified_pipeline: "v5.2 22/22 tests pass locally and on GitHub Actions CI; Phase 1 multi-shot EDL proof Short vid_job_1798796714211 rendered on Kaggle CPU v9, passed quality gate, uploaded to R2 (7.46 MB), registered in D1 (29 videos)"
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
  d1_database: "simplyytr-studio-db (19c24bb5-b153-44f6-8e0d-610cecad647b, APAC, 8 tables, render_jobs.edl_json added)"
  r2_bucket: "simplyytr-media (Standard, 29 videos: 28 podcast clips + 1 Phase 1 multi-shot EDL proof Short)"
  kaggle_worker: "https://www.kaggle.com/code/etlabcode/simplyytr-render-worker (private, CPU scheduled mode, enable_gpu: false, Version 9 COMPLETE)"
  kaggle_config_dataset: "https://www.kaggle.com/datasets/etlabcode/simplyytr-worker-config (private; zero UserSecretsClient dependency)"

verification_summary:
  v5_2_tests: "22/22 pass locally and on GitHub Actions CI"
  phase_1_proof_short:
    video_id: "vid_job_1798796714211"
    title: "The Hidden Gold Vault Under Manhattan"
    video_url: "https://simplyytr-tg-studio.etlabcode.workers.dev/media/renders/job_1798796714211/video.mp4"
    thumb_url: "https://simplyytr-tg-studio.etlabcode.workers.dev/media/renders/job_1798796714211/thumb.jpg"
    size_bytes: 7460691
    resolution: "1080x1920 30fps h264 + aac 48kHz stereo"
    http_status: "200 OK (video/mp4 and image/jpeg)"
    kaggle_version: "Version 9 (KernelWorkerStatus.COMPLETE)"
    visual_note: "All 10 shots rendered with crisp studio cards, kinetic #FFE500 ASS captions, red top signal bar, and animated bottom progress bar (overlay filter). Wikimedia fell back to studio cards (ORIGINAL_SYNTHETIC) — add contact URL User-Agent & diagnostic logging in Phase 2."
  remaining_optional:
    - "Enable daily Schedule in Kaggle UI (cannot be set via Kaggle CLI)"
    - "Add tracked UC... rss_feed_ids per creator in Mini App -> Creators -> RSS"
    - "Rotate TELEGRAM_BOT_TOKEN and GEMINI_API_KEY previously shared in chat"
    - "Keep autonomy SUPERVISED until ready to opt into AUTONOMOUS"
    - "Direct YouTube Data API auto-upload remains intentionally off (phone-first Copy-to-YouTube delivery)"
