# Engineering Lessons

## L-0001: Inspect All Tracked Storage Directories
- **Observation:** `.gitignore` contained `storage/chrome_profile/` instead of `apps/storage/chrome_profile/` or `**/chrome_profile/**`, allowing an entire user profile to be committed into Git without developer realization.
- **Evidence:** 500+ files tracked in `apps/storage/chrome_profile/` under commit `f3d038d`.
- **Status:** PROMOTED (2026-10-09)
- **Guideline:** Always use recursive wildcards (`**/pattern/**`) in root `.gitignore` for security-sensitive local directories.

## L-0002: Check Build Compilability Before Trusting Architecture Docs
- **Observation:** The repository README advertised an advanced SOTA platform, but `apps/backend` could not compile due to a missing import (`puppeteerUploader.ts`).
- **Evidence:** `import { uploadViaPuppeteer } from '../services/puppeteerUploader'` in `publish.ts` and `youtubePublisher.ts` where the target file does not exist.
- **Status:** PROMOTED (2026-10-09)
- **Guideline:** Run static analysis and type checks across all packages during initial forensics before accepting documentation claims.

## L-0003: Keep Worker Code Zero-Dependency and Web-Crypto-Only for Node/Workers Parity
- **Observation:** The v5.2 Worker is imported directly by Node tests (`import('../cloudflare-tg-app/src/worker.js')`) while deployed via Wrangler. Any Node-only crypto/Buffer import or unresolved local module breaks one runtime.
- **Evidence:** `packages/core/src/sourceGrounding.mjs` uses only `globalThis.crypto.subtle`, `TextEncoder`, `fetch`, and standard JS; tests import both `autonomy.js` and the Worker directly in Node with 20/20 pass.
- **Status:** PROMOTED (2027-01-01)
- **Guideline:** New Worker-shared modules must use Web-standard APIs only and be covered by a Node test that imports the Worker module directly; verify Mini App inline JS with `node --check`.
