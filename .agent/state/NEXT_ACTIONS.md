# Next Actions

0. **Global YouTube Skills Install — COMPLETE (201 skills in C:\\Users\\Hp\\.agents\\skills):**
   - Remaining 4 targeted misses (`eat-pray-ai/yutu`, `baoyu-youtube-transcript`, `youtube-pipeline`, `krea-ai/faceless-video`) failed with GitHub connection resets; functional equivalents are installed (`youtube-transcript`, `youtube-transcribe`, `youtube-data`, `higgsfield-faceless-video`, `faceless-channel`). Re-run via `%TEMP%\opencode\skills_retry_worker.ps1` on a faster network if wanted.
   - `buruviqis88/agent-skills-kit` is unreachable (deleted/private) — skip permanently. `heygen-com/hyperframes` entries duplicate OpenCode-native hyperframes skills.
1. **Run DB-Dependent Verification Locally:**
   - Provision `.env` (DATABASE_URL, PIPELINE_SECRET, GROQ_API_KEY), apply migrations (`npx prisma migrate deploy --schema=packages/database/prisma/schema.prisma`), create `storage/processed/`, then run full `npm test` and `scripts/cloud_daemon.mjs --once` to confirm the autonomous loop end to end.
2. **Optional Autonomy Extensions (future ADRs):**
   - Add additional SSRF-safe citable retrievers beyond signal URL + Wikipedia so more topics can pass verbatim verification.
   - Wire real YouTube Analytics API `averageViewPercentage` into `/api/cron/analytics` (currently retentionScore intentionally left unset).
   - Replace dead `enableSelfLearningAI` top-performer prompt context (currently only used by trigger route) and consolidate duplicated orchestrators (`trigger` vs `auto-trigger`).
3. **Final Checks Before Switching GitHub Visibility to Public:**
   - Verify you have revoked/rotated historical provider credentials (`myaccount.google.com/device-activity`, Google Cloud OAuth secret, `PIPELINE_SECRET`, R2/Supabase/API keys per [`docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md`](../../docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md)).
   - Contact GitHub Support (`https://support.github.com/contact`) to purge any cached unreachable commit views (`0daf3ae`, `f3d038d`, `50845a1`) on `simply1git/simplyytr`, then switch repository visibility to **Public** under **Settings → Danger Zone → Change visibility**.
2. **Deploy 24/7 Cloud Node (Oracle ARM / VPS):**
   - Clone `https://github.com/simply1git/simplyytr.git` on your server, configure `.env`, and run `./deploy.sh` per [`docs/CLOUD_24_7_DEPLOYMENT.md`](../../docs/CLOUD_24_7_DEPLOYMENT.md).
3. **Optional Local Mirror Cleanup:**
   - After confirming GitHub UI shows only the scrubbed history, you may delete the local backup mirrors inside `scratch/cleanup/` (`simplyytr-pre-public-backup.git`, etc.).
