# Next Actions

1. **Final Checks Before Switching GitHub Visibility to Public:**
   - Verify you have revoked/rotated historical provider credentials (`myaccount.google.com/device-activity`, Google Cloud OAuth secret, `PIPELINE_SECRET`, R2/Supabase/API keys per [`docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md`](../../docs/build-readiness/PHASE_5A_CREDENTIAL_ROTATION_PLAN.md)).
   - Contact GitHub Support (`https://support.github.com/contact`) to purge any cached unreachable commit views (`0daf3ae`, `f3d038d`, `50845a1`) on `simply1git/simplyytr`, then switch repository visibility to **Public** under **Settings → Danger Zone → Change visibility**.
2. **Deploy 24/7 Cloud Node (Oracle ARM / VPS):**
   - Clone `https://github.com/simply1git/simplyytr.git` on your server, configure `.env`, and run `./deploy.sh` per [`docs/CLOUD_24_7_DEPLOYMENT.md`](../../docs/CLOUD_24_7_DEPLOYMENT.md).
3. **Optional Local Mirror Cleanup:**
   - After confirming GitHub UI shows only the scrubbed history, you may delete the local backup mirrors inside `scratch/cleanup/` (`simplyytr-pre-public-backup.git`, etc.).
