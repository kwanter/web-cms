# Documentation Index

**Master navigation with token cost estimates**

---

## Session Start (Essential - ~800 tokens)

Load these files at every session start:
- `AGENTS.md` — canonical repo guide, read first
- `.claude/COMMON_MISTAKES.md` (~350 tokens)
- `.claude/QUICK_START.md` (~100 tokens)
- `.claude/ARCHITECTURE_MAP.md` (~150 tokens)

## Task-Specific Topics (Load As Needed)

Add your topic files in `docs/learnings/` and list them here with token estimates.

## Current Reference

- `docs/api.md` — API surface notes
- `docs/superpowers/specs/2026-10-19-cms-origin-isolation-design.md` — approved
  design for separating public translation from CMS authentication.
- `docs/superpowers/specs/2026-10-24-sipp-date-push-reconciliation-design.md` —
  approved design for the date-scoped SIPP push: the office runner reconciles
  one hearing date per invocation, dry run unless `--apply` is given.
- `ops/SIPP-PUSH.md` — office-LAN SIPP push runbook (rolling and date-scoped).
- `ops/SIPP-SCHEDULE-RECONCILIATION.md` — SIPP schedule reconciliation contract
  and the staged repair rollout before the unique index.
- Architecture decision records use numbered files in `docs/adr/` and legacy
  `docs/adr-*.md` files at the docs root.
- `docs/adr/0010-cms-origin-isolation.md` — isolate CMS authentication from
  public translation scripts.
- `docs/adr/0011-single-level-cms-api-host.md` — single-level `admin-api` CMS
  API host with host-only cookies, JSON CSRF bootstrap, and client auth gate.

## Archives

- `docs/archive/2026-08-15/` — architecture rounds 1-9 plans (completed).
- `docs/archive/2026-08-16/` — round 10 plan (completed; codegen deferred with
  evidence — see plan header for the round-11 spec-repair prerequisite).
- `docs/archive/2026-08-21/` — architecture, audit-follow-up, and cleanup plans (completed).
- `docs/archive/2026-08-25/` — architecture review follow-up plan (completed).
- `docs/audit-2026-09-05/` — security & tech-debt delta audit (verdict: no new exploitable
  findings; the P2 dependency bumps shipped in v1.8.1 via plan-hardening-2026-09-05).
- `docs/audit-2026-11-09/` — dependency triage. The 6 Dependabot alerts are dev-only
  frontend transitives, but the backend workflow has failed at `composer audit` since
  2026-11-07 (11 production Symfony advisories) and skipped PHPUnit/PHPStan since; the
  frontend step omits dev and reports zero on the same tree.
- `docs/audit-2026-11-20/security-remediation.md` — source audit of the auth, signature,
  upload, sanitizer, outbound and updater boundaries; remediation status per finding,
  including the storage-deny runbook correction and the pending history purge.
- `docs/audit-2026-11-24/security-remediation.md`: follow-up security hardening for
  Sanctum PAT vs browser-session isolation, secret setting audit redaction and scrub
  migration, password re-auth and file-session invalidation, media trash ownership,
  updater tar.gz/hardlink checks, and frontend/API resource hardening.
- `docs/audit-2026-11-24/cve-assessment.md`: read-only CVE and ecosystem reachability
  assessment at `e7b243c4` (`VERSION` 1.22.6) covering lockfiles, PHP/Node host runtimes,
  GitHub Actions, Dependabot PRs, and Livewire/Laravel upstream security deltas.
- `docs/audit-2026-11-24/REPORT.md` and `docs/audit-2026-11-24/findings.json`: redacted
  `run-7` security audit record at `d193343e` (`VERSION` 1.22.6), covering 91 Wave 1
  units across 15 priority groups with Docker sandbox checks and independent Phase 3/5
  verification (6 deferred groups disclosed as gaps).
- `docs/archive/2026-11-26/plan-security-remediation-2026-11-26.md`: completed remediation
  plan for the 15 confirmed `run-7` findings (`6 MEDIUM`, `9 LOW`), `league/csv`
  advisory (`PKSA-kwst-yd6p-pksp`), and Tiered Nonce CSP (`ADR-004`).
- Active plans live at repo root as `plan-*.md` while executing; archive via
  `ops/scripts/archive-plan.sh`.
- Dated audit outputs (`docs/audit-*/`) remain as historical evidence.

---

**Last Updated**: 2026-12-18
