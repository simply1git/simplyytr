# Architecture Decision Records (ADRs)

## D-0012 Opt-in autonomous channel operation with verbatim source verification (mirrors docs/adr/ADR-012)
- **Context:** Jobs were always persisted as `NEEDS_REVIEW` even with all gates green, claim verification trusted LLM `verified` flags, the worker loop spun creating unbounded review backlogs, publishing metadata omitted synthetic-media disclosure, and analytics fabricated a retention score from scraped views.
- **Decision:** Add explicit `SystemSettings.autonomyMode` (`SUPERVISED` default / `AUTONOMOUS` opt-in). In `AUTONOMOUS` mode a job is auto-promoted to `SCRIPTED` only when all quality gates pass, the strict content contract validates, and EVERY factual claim matches a verbatim quote in bytes retrieved via the SSRF-safe fetcher (SHA-256 hashed, HMAC-signed retrieval receipt). Unverifiable jobs stay `NEEDS_REVIEW`. Worker loops get backlog caps + backoff; worker credentials move from config payload to worker env; `containsSyntheticMedia` disclosure added; no metric is fabricated.
- **Status:** APPROVED & IMPLEMENTED (2026-12-27), verified by `npm run test:autonomy` (22/22), `test:security` (43/43), `test:grounding` (14/14), `test:provenance` (19/19), `npm run build`, `tsc --noEmit`.

## D-0001 Builder portability
- **Context:** Antigravity, Codex, Cursor, Claude Code, Cline, Copilot may be used interchangeably.
- **Decision:** Project knowledge, state, and task contracts must live in repository-controlled canonical files (`.agent/`, `docs/`, `schemas/`), never in a builder's private chat history.
- **Status:** APPROVED & IMPLEMENTED (2026-10-08)

## D-0002 Provider independence
- **Context:** Paid APIs may become unavailable, rate-limited, or unwanted.
- **Decision:** SIMPLYYTR decides WHAT; pluggable providers decide HOW. The core platform must operate with 0 paid cloud AI keys.
- **Status:** APPROVED (2026-10-08)

## D-0003 Modular monolith first
- **Context:** Early microservice architectures create unnecessary network latency, deployment overhead, and failure modes.
- **Decision:** Build SIMPLYYTR 2.0 as a modular monolith in Python (FastAPI) with PostgreSQL + pgvector, deploying workers only for heavy compute.
- **Status:** APPROVED (2026-10-08)

## D-0004 Clean Core Rebuild over Legacy Patching
- **Context:** Phase 0 audit revealed dual conflicting backends (Express vs Next.js API), broken imports, committed Chrome session profiles, hardcoded fallback secrets, and Content ID evasion scraping in `simply1git/simplyytr`.
- **Decision:** Do not patch or build directly on top of legacy Node/Express/Puppeteer backend. Build SIMPLYYTR 2.0 clean in `apps/core` (FastAPI) and selectively migrate only reusable components (CSS styling, Zod schemas, FFmpeg filters, prompt structures).
- **Status:** APPROVED in Phase 0 (2026-10-09)

## D-0005 Official YouTube Data API over Stealth Browser Automation
- **Context:** Legacy codebase uses Puppeteer stealth to automate YouTube Studio shadow DOM, posing severe account termination risks.
- **Decision:** Strictly use official YouTube Data API v3 resumable uploads with standard OAuth 2.0 authorization codes and automated synthetic media disclosures.
- **Status:** APPROVED in Phase 0 (2026-10-09)
