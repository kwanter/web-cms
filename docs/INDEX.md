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
- Architecture decision records use numbered files in `docs/adr/` and legacy
  `docs/adr-*.md` files at the docs root.
- `docs/adr/0010-cms-origin-isolation.md` — isolate CMS authentication from
  public translation scripts.

## Archives

- `docs/archive/2026-08-15/` — architecture rounds 1-9 plans (completed).
- `docs/archive/2026-08-16/` — round 10 plan (completed; codegen deferred with
  evidence — see plan header for the round-11 spec-repair prerequisite).
- `docs/archive/2026-08-21/` — architecture, audit-follow-up, and cleanup plans (completed).
- `docs/archive/2026-08-25/` — architecture review follow-up plan (completed).
- `docs/audit-2026-09-05/` — security & tech-debt delta audit (verdict: no new exploitable
  findings; the P2 dependency bumps shipped in v1.8.1 via plan-hardening-2026-09-05).
- Active plans live at repo root as `plan-*.md` while executing; archive via
  `ops/scripts/archive-plan.sh`.
- Dated audit outputs (`docs/audit-*/`) remain as historical evidence.

---

**Last Updated**: 2026-10-19
