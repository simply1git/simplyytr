# Current State
status: SIMPLYYTR_5_2_CLEAN_ROOT_LIVE_ON_CLOUDFLARE_AND_TELEGRAM
current_phase: PHASE_30_CLEAN_REPO_ROOT_PROMOTION
current_task: v5.2-promoted-to-root-legacy-clutter-removed-archived-on-archive-v2
last_verified_pipeline: "v5.2_17_of_17_tests_plus_56_of_56_live_r2_media_head_checks"
active_branch: "main"
head_commit: "ffbf436"
backup_branch: "archive-v2 (6990e5f)"
primary_workspace_path: "D:\\Projects\\SIMPLYYTR"
secondary_workspace_path: "D:\\Projects\\openyoutube (clone synced to main@ffbf436, 2027-01-01)"
canonical_handoff_doc: "docs/HANDOFF.md"

checkpoint_2027_01_01_legacy_pipeline_adr12:
  - "ADR-12 opt-in autonomous operation was implemented on the LEGACY (pre-v5.2) pipeline and preserved on branch `adr-12-opt-in-autonomy` (base fec136a + 9187c8f + 00bfcdc), pushed to origin."
  - "Scope: SystemSettings.autonomyMode (SUPERVISED default / AUTONOMOUS opt-in); auto-promotion to SCRIPTED only when ALL quality gates pass AND the strict content contract validates AND every factual claim matches a verbatim quote in SSRF-safely retrieved source bytes (SHA-256 hashed, HMAC-signed retrieval receipt); otherwise job stays NEEDS_REVIEW (fail-closed)."
  - "Also includes: NEEDS_REVIEW backlog cap (MAX_PENDING_REVIEW_BACKLOG), Kaggle worker backoff on 404/held jobs, worker storage credentials read from worker env (never from worker-job config), containsSyntheticMedia upload disclosure, honest analytics (no fabricated retentionScore, no view zeroing on scrape miss), GEMINI/GROQ provider routing, webhook inline publish quota guards."
  - "Verified on that branch: test:autonomy 22/22, test:security 43/43, test:grounding 14/14, test:provenance 19/19, npm run build, tsc --noEmit, credential guard."
  - "Decision pending: whether to port ADR-12 concepts (opt-in autonomy mode, verbatim claim verification, backlog caps) into the v5.2 Cloudflare architecture; the legacy branch remains the reference implementation."

live_endpoints:
  cloudflare_account: "etlabcode@gmail.com (b05a91eb15f90990158042879099b0b3)"
  worker_api: "https://simplyytr-tg-studio.etlabcode.workers.dev"
  worker_health: "https://simplyytr-tg-studio.etlabcode.workers.dev/health"
  telegram_mini_app: "https://simplyytr-tma.etlabcode.workers.dev"
  desktop_studio_os: "https://simplyytr-tma.etlabcode.workers.dev/studio.html"
  telegram_bot: "@SimplyytrStudio_bot (webhook registered)"
  d1_database: "simplyytr-studio-db (19c24bb5-b153-44f6-8e0d-610cecad647b, APAC, 7 tables)"
  r2_bucket: "simplyytr-media (Standard, 28 MP4s + 28 thumbs, 1045.7 MB)"

verification_summary:
  v5_2_tests: "17/17 pass (0 failures), including global Pause/Resume 409 guard, job Pause/Resume/Delete, video Delete freeing R2+D1, drawtext Windows font/expansion fix, R2 path-traversal guard, HTTP 206 Range streaming, and RSS channel ID validation"
  live_media_check: "56/56 HTTP 200 (28 videos + 28 thumbnails), HTTP 206 Partial Content Range streaming verified"
  secrets_configured: "TELEGRAM_BOT_TOKEN, GEMINI_API_KEY, TELEGRAM_WEBHOOK_SECRET, PIPELINE_SECRET, TELEGRAM_OPERATOR_CHAT_ID (values stored only in Cloudflare Worker secrets; 0 tracked in git)"
  credential_guard: "PASSED on every commit (2131536, 759592c, fec136a)"
  not_yet_configured:
    - "MODAL_WEBHOOK_URL (new Render jobs queue in D1 as QUEUED_NO_GPU until Modal worker is deployed)"
    - "Automated YouTube Data API upload (phone-first 1-tap Copy-to-YouTube is active)"
    - "R2_PUBLIC_URL custom domain (streaming runs via Worker /media/*)"
    - "Hourly cron RSS scan implementation & strict operator auth on POST /api/*"
    - "Persist CSV Bandit updates into D1 bandit_weights"
  safety_preservations:
    - "All 28 podcast clips tagged VERIFY_RIGHTS; starter creator/bounty rows labeled SEED METRICS / (D1 Seed)"
    - "Legacy v2/v3.5 codebase removed from main (544 -> 110 tracked files; ~5.7 GB local clutter freed) and preserved at origin/archive-v2 (6990e5f)"
