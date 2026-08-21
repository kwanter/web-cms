# ADR-002: Wire-Contract Type Strategy

**Date:** 2026-08-21
**Status:** Accepted — hand-maintained types + contract tests; codegen rejected.

## Context

Three representations of the API wire shape accumulated across rounds 10-11:
hand types pinned by contract tests, a committed 620KB OpenAPI spec with a
backend CI drift gate, and a 6.5k-LOC generated TS file. The generated file
sat with zero importers for days (round-11 interrupted before wiring imports);
the 2026-08-21 cleanup deleted it; uncommitted WIP re-added it the same day.

## Decision

1. Frontend adapter: hand-maintained `cms-types.ts` / `cms-admin-types.ts`,
   pinned by `backend/tests/Feature/Api/V1/Contract/`. Single source of truth
   for the frontend.
2. `backend/storage/api-specs/openapi.json` + the `scramble:export` drift gate
   in `backend.yml` stay: backend API documentation + early shape-drift
   canary. Nothing frontend-side consumes the spec.
3. API codegen (openapi-typescript, gen scripts, drift-gating generated files)
   is rejected. Re-proposing requires superseding this ADR with new evidence.

## Consequences

- One mechanism per side: contract tests (frontend), spec gate (backend docs).
- No generated artifacts in the frontend tree; no `openapi-typescript` dep.
