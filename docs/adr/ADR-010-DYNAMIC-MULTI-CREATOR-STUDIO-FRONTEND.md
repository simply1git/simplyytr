# ADR-010: Dynamic Multi-Creator Studio Frontend & Dual-Channel Brand Kits

**Status:** ACCEPTED  
**Date:** 2026-11-25  
**Deciders:** Antigravity Architect, SIMPLYYTR Studio Engineering  

---

## 1. Context & Legacy UI Audit

Prior to this decision, the SIMPLYYTR web frontend lived inside a single 5,829-line React component (`apps/web/src/app/page.tsx`) with nine top-level sidebar tabs (`CORE`, `PODCAST`, `PULSE`, `COMPLIANCE`, `RLYA`, `NODES`, `REVENUE`, `SETTINGS`, `LOGS`).

A forensic audit identified three structural defects:
1. **Creator-Hardcoding Coupling:** Metadata fallbacks, channel watermarks, and new creator defaults hardcoded references to `@rajshamani` and `Figuring Out` across `channel_profiles.json`, `/api/pipeline/podcast/route.ts`, `youtube_packaging_suite.py`, and `long_form_masterclass_engine.py`, preventing clean multi-creator operation for BeerBiceps, DOAC, Lex Fridman, or user-added YouTube `@handles`.
2. **Legacy Clutter & Unverified Mockups:** The default route landed on a legacy affiliate queue (`CORE`), while static placeholder tabs (`PULSE` fake competitor feed, `REVENUE` static yield cards, `NODES` hardcoded cluster labels) occupied primary navigation and diluted real video operations.
3. **Scroll-Heavy Monolith & Slow Style Feedback:** Styling subtitle presets or checking safe zones required scrolling past hero banners and waiting on FFmpeg re-renders instead of real-time visual preview.

### Legacy Feature Audit Matrix
Per `AGENTS.md` ("Do not silently delete legacy functionality; audit it first"):
- **Preserved inside `Studio` / `Creators & Ingest` / `Distribution Matrix`:** All `/api/pipeline/podcast` actions, episode ingestion, channel fetching (`yt-dlp`), word-level transcription editing, preset re-rendering, 16:9 masterclass rendering, B-roll splicing, CapCut launch, dual-channel branding persistence.
- **Preserved inside `System & Compliance Lab`:** Pipeline Queue controls (`/api/pipeline/control`, `/api/pipeline/trigger`, `/api/pipeline/publish`), 6-Tab Quality & Provenance Inspector Modal (3x3 Contact Sheet, Quality Gates, Acoustic Subtitle Diagnostics, EDP Timeline, Rights/Provenance), Content ID Compliance Scanner (`/api/compliance/scan`), Live Telemetry Logs (`/api/pipeline/logs`), Engine Settings (`/api/settings`).
- **Retired (Static Mockups Replaced):** Hardcoded static placeholder cards in `PULSE`, fabricated yield cards in `REVENUE`, static cluster assumptions in `NODES`, and decorative uncalibrated waveform bars.

---

## 2. Architecture Decisions

1. **Creator-Agnostic Dual-Channel Network Model:** Every creator profile carries independent mother source metadata (`name`, `host_name`, `show_title`, `handle`, `style_preset`, `brand_colors`), Stream A (`shorts_channel`), and Stream B (`clips_channel`). Adding any YouTube `@handle` dynamically synthesizes tailored Stream A/B defaults and aesthetic Brand Kits while remaining inline-editable.
2. **Modular 4-Mode Studio Architecture (`apps/web/src/components/studio/`):**
   - `Studio`: Zero-scroll desktop NLE layout with Left Fleet Navigator, Center Hero Video Stage (Real-Time Live CSS Karaoke & Safe-Zone Preview + real duration-mapped Timeline Dock), and Right Inspector Deck.
   - `Creators & Ingest`: Multi-creator Brand Kit manager, YouTube channel fetcher, and automated ingestion status bar.
   - `Distribution Matrix`: Cross-channel Stream A vs Stream B asset readiness table backed strictly by real artifact & catalog telemetry.
   - `System & Compliance Lab`: Dedicated engineering & governance cockpit housing all audited legacy queue controls, compliance scanner, logs, settings, and inspector modals.
3. **Security Hygiene:** Client components under `apps/web/src/` must maintain zero references to server secrets (`PIPELINE_SECRET`, `NEXT_PUBLIC_PIPELINE_SECRET`).

---

## 3. Consequences
- Positive: True multi-creator parity across UI, API, and Python packaging engines; sub-millisecond style previewing; dramatically reduced bundle coupling and improved developer maintainability.
- Operational requirement: Any new creator added via `add_channel` receives complete Stream A & Stream B scaffolding out of the box.
