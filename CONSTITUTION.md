# Project Constitution — web-cms (PN Tanah Grogot Headless CMS)
<!-- markdownlint-disable  -->

<!--
  Established at TDD-Spec bootstrap (2026-09-21). Reviewed when major architectural
  paradigms shift. Governs both backend/ (Laravel 12) and frontend/ (Next.js 16).
-->

## Project Profile

- **Project Name:** web-cms
- **Mission:** Headless CMS for PN Tanah Grogot (Indonesian district court): content
  publishing (posts, pages, collections, menus), public integrations (SIPP court
  schedules, RSS, YouTube, visitor stats), and a self-deploying cPanel release pipeline.
- **Tech Stack:**
  - Backend: PHP 8.3+, Laravel 12, Filament v4 (ops console only), Sanctum v4,
    PHPUnit 11, Pint, Larastan 3, SQLite (dev/test) / MySQL 8 (prod).
  - Frontend: Next.js 16, React 19, TypeScript 5 (strict), Tailwind v4,
    Vitest 3, npm.
  - Packages: `packages/updater/` (sealed deployment subsystem, `WebCms\Updater`).

## Core Principles

### I. Test-First Mandate (NON-NEGOTIABLE)
- Functional code is NEVER written before a failing test exists at a pre-agreed seam.
- The Red-Green-Refactor cycle is strictly enforced across all development and bug remediation tasks.
- Tests assert **State and Outcomes**, never internal implementation details or interactions.

### II. Specification-Driven Truth
- Specifications in `/spec/` are executable sources of truth.
- Code serves the specification; changes to system behavior must originate in the
  specification before being reflected in code.
- Wire contract types (`frontend/src/lib/cms-types.ts`, `cms-admin-types.ts`) are
  pinned by backend contract tests (`backend/tests/Feature/Api/V1/Contract/`):
  if a contract test fails, BOTH sides are updated together — never one side only.

### III. Vertical Slicing (Tracer Bullets)
- Features are delivered as complete, end-to-end vertical slices (migration/model →
  API contract → client → UI).
- Layer-by-layer horizontal slicing is strictly forbidden.

### IV. Domain Language Fidelity
- All technical identifiers, database columns, API payloads, and test descriptions
  must strictly match the canonical terms defined in `CONTEXT.md`.
- Domain terms are bilingual-safe: public API/DTO names in English
  (`SippSchedule`, `IntegrationRun`), Indonesian user-facing copy allowed.

### V. Simplicity & Minimal Footprint (Rule 0)
- The simplest solution that passes the test suite is always chosen first.
- Premature abstractions (factories, generic handlers) are prohibited until at
  least three concrete use cases demand them.
- **Sealed zones:** `packages/updater/` and the WordPress importer
  (`backend/app/Support/Imports/`) accept no new features and no structural
  refactors without an ADR and full deploy-pipeline / rehearsal testing.

## > **Last Amended On:** 2026-09-21
