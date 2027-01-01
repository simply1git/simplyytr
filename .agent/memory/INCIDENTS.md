# Incidents Register

## INC-0006: Orchestrator log/status mismatch and unverifiable claim flags
- **Date:** 2026-12-27
- **Severity:** MEDIUM (truthfulness/integrity defect; no data leaked)
- **Component:** `apps/web/src/app/api/lib/agenticOrchestrator.ts`
- **Description:** The quality-gate log asserted `status: SCRIPTED -> Ready for GPU Render` while the row was always persisted as `NEEDS_REVIEW`; claim `verified` flags produced by the LLM were copied into packages as evidence without any independent retrieval check.
- **Immediate Impact:** Operators were told jobs were approved when they were not; packages carried unverifiable `verified:false` claims that could never pass the strict contract for approval, making the auto path permanently dead.
- **Action Taken:** ADR-012 implemented: status decided by policy gate (`evaluateAutonomyApproval`) after contract validation; claims independently verbatim-verified against SSRF-safely retrieved source bytes with HMAC receipts; log/trace now reflect actual persisted status (`autoApproved`, `evidenceVerifiedCount`).
- **Resolution Status:** RESOLVED (2026-12-27); covered by `tests/pipeline/autonomous_operation.test.mjs`. (Numbered INC-0006 to avoid collision with the INC-0002..INC-0005 entries recorded in the Phase-0 transfer manifest.)

## INC-0001: Committed Chrome Session Profile Discovery
- **Date:** 2026-10-09
- **Severity:** CRITICAL
- **Component:** `apps/storage/chrome_profile/`
- **Description:** Forensic scan discovered 500+ files comprising a genuine Google Chrome user data profile committed to Git history.
- **Immediate Impact:** Potential session credential and cookie exposure.
- **Action Taken:** Quarantined in Phase 0; flagged as SEC-001; remediation plan scheduled for immediate user action and Task 1.1 execution.
- **Resolution Status:** IN PROGRESS (Awaiting user session revocation and git history scrubbing).
