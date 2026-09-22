---
goal: Restore production PDF viewing by serving the pdf.js worker from a JavaScript MIME path
version: 1.0
date_created: 2026-09-22
status: "Planned"
tags: ["bug-fix", "remediation", "patch", "tdd"]
---

# Introduction

![Status: Planned](https://img.shields.io/badge/status-Planned-blue)

Every published PDF falls back to the download message in production
(`spec/spec-feature-editor-attachment-library-picker.md` §9.1 KL-002). Root
cause, verified against the live host on 2026-09-22:

- pdf.js **v6.3.289** is ESM-only and constructs the worker as a **module
  script**: `new Worker(workerSrc, { type: "module" })`
  (`node_modules/pdfjs-dist/build/pdf.mjs:16304`). Browsers enforce strict
  JavaScript MIME checking for module scripts.
- The production host serves `/pdf.worker.min.mjs` as
  **`application/octet-stream`** (verified: HTTP 200, octet-stream), so the
  worker never loads.
- The fake-worker fallback re-imports the same file
  (`pdf.mjs:16418` `await import(...)`), fails on the same strict MIME check,
  and rejects the `getDocument` capability (`pdf.mjs:16378`) — the
  `renderPdfViewers()` catch then renders the fallback message.
- The same host serves `.js` assets as **`application/javascript;
  charset=UTF-8`** (verified on a deployed Next chunk), and local development
  is unaffected because `next dev` serves `.mjs` as `text/javascript`.

The proxy chain is healthy (proxy 200 / 4.3 MB / 2.6 s; direct storage 200;
CSP `worker-src` falls back to `script-src 'self'`), so the MIME path is the
single root cause. Fix: ship the worker from a `.js` filename and pin its
`Content-Type` through app-owned headers — no server configuration, which is
the environment-specific, silently-failing class ADR-0006 declined for CORS.

## 1. Requirements & Constraints (Fix Constraints)

- **REQ-001**: The build MUST emit the worker at `public/pdf.worker.min.js`
  so the production host serves it with a JavaScript MIME type.
- **REQ-002**: `GlobalWorkerOptions.workerSrc` MUST be `/pdf.worker.min.js`.
- **REQ-003**: The emitted `.js` worker MUST be byte-identical to
  `node_modules/pdfjs-dist/build/pdf.worker.min.mjs` (anti-drift).
- **REQ-004**: The app MUST declare `Content-Type: text/javascript` for the
  worker path via `next.config.ts` `headers()` — the response MIME must not
  depend on host defaults.
- **REQ-005**: The viewer degradation contract (picker spec REQ-006 / AC-014)
  MUST keep holding for any remaining failure cause.
- **CON-001**: No backend changes.
- **CON-002**: No new runtime dependency; the copy script stays
  dependency-free (`node:fs`, `node:module`).
- **CON-003**: Existing `attachments/…` proxy behaviour (ADR-0006/0007) is
  untouched.
- **CON-004**: Floor-Guard — no suppressions or skipped tests. The existing
  pin at `src/lib/attachment.test.ts:263` is UPDATED to the new path as part
  of the fix; the pinned value is the defect vector, so this is a documented
  amendment, not a weakening.
- **CON-005**: The fix ships as an independent hotfix release
  (`VERSION` → `1.16.6`), decoupled from the library-picker feature.
- **SEC-001**: The worker stays a static same-origin asset; no new route
  surface, no client-controlled upstream.

## 2. Implementation Steps (Prove-It Sequence)

> **⚠️ EXECUTION DIRECTIVE FOR AI AGENTS (`/tdd-write-code`):**
> Execute phase by phase. Run the verification task at the end of each phase,
> then STOP AND WAIT for explicit user approval before the next phase.

### Implementation Phase 1: Test Writing (Prove-It Regression Test)

- **GOAL-001:** Reproduce the defect contract: the build emits no
  JavaScript-MIME worker path, and no app-owned MIME header exists for it.

| Task | Description | Ref ID | Done | Date |
| --- | --- | --- | --- | --- |
| TASK-001 | New copier test (N1) | REQ-001/003 | [x] | 2026-09-22 |
| TASK-002 | New header-rule test (N2) | REQ-004 | [x] | 2026-09-22 |
| TASK-003 | New workerSrc contract test (N3) | REQ-002 | [x] | 2026-09-22 |
| TASK-004 | VERIFY: three tests MUST fail (RED) | CON-004 | [x] | 2026-09-22 |
| TASK-005 | APPROVAL: 🛑 stop for user approval | - | [ ] | |

Notes:

- **N1 (TASK-001)** — new `frontend/scripts/copy-pdf-worker.test.mjs`:
  spawn `node scripts/copy-pdf-worker.mjs` with a temp `cwd`, then assert
  `public/pdf.worker.min.js` is emitted, a stale `public/pdf.worker.min.mjs`
  is removed, and the emitted bytes equal the installed
  `node_modules/pdfjs-dist/build/pdf.worker.min.mjs`.

#### Phase 1 execution evidence (2026-09-22)

- Command: `npx vitest run scripts/copy-pdf-worker.test.mjs
  next.config.test.ts src/lib/attachment.test.ts`.
- Result: **5 failed, 22 passed, exit 1** — every failure is a plain
  AssertionError for the expected reason:
  1. copier emits `.js` → `expected false to be true` (asset missing);
  2. copier removes stale `.mjs` → `expected true to be false` (asset still
     written);
  3. byte-identity → `expected false to be true`;
  4. header rule → `expected undefined to be defined`;
  5. workerSrc → `expected '/pdf.worker.min.mjs' to be
     '/pdf.worker.min.js'`.
- Two earlier runs failed for the wrong reasons (a missing `mkdtempSync`
  import, then importing it from `node:os` instead of `node:fs`) — the test
  harness was fixed first so the recorded RED is for the expected reason, per
  TASK-004's constraint.
- ESLint on the three new/updated test files: no issues. The other 22 tests
  in `attachment.test.ts` keep passing.
- **N2 (TASK-002)** — assert `next.config.ts` `headers()` contains a rule for
  source `/pdf.worker.min.js` with header `Content-Type: text/javascript`.
- **N3 (TASK-003)** — assert the viewer worker URL contract resolves to
  `/pdf.worker.min.js` (drives the `attachment.test.ts` pin update).

### Implementation Phase 2: Minimal Root Cause Remediation

- **GOAL-002:** Emit a JavaScript-MIME worker path, point the viewer at it,
  and own the response MIME via app headers.

| Task | Description | Ref ID | Done | Date |
| --- | --- | --- | --- | --- |
| TASK-006 | Copier emits .js; purge stale .mjs (N4) | REQ-001/003 | [x] | 2026-09-22 |
| TASK-007 | workerSrc path + test pin update (N5) | REQ-002 | [x] | 2026-09-22 |
| TASK-008 | next.config Content-Type rule (N6) | REQ-004 | [x] | 2026-09-22 |
| TASK-009 | VERIFY (GREEN): focused + full checks | CON-004 | [x] | 2026-09-22 |
| TASK-010 | APPROVAL: 🛑 stop before the release phase | - | [ ] | |

Notes:

- **N4 (TASK-006)** — copy `pdfjs-dist/build/pdf.worker.min.mjs` to
  `public/pdf.worker.min.js`; delete a stale `public/pdf.worker.min.mjs` if
  present; keep the console notice.
- **N5 (TASK-007)** — `src/lib/attachment.ts`:
  `GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js"`; update the pin in
  `src/lib/attachment.test.ts:263` to the new path (CON-004 amendment).
- **N6 (TASK-008)** — `next.config.ts` `headers()`: add a rule for source
  `/pdf.worker.min.js` with header `Content-Type: text/javascript`, placed
  before the `/:path*` catch-all.
- **TASK-009 detail** — the three Phase 1 tests pass; then `npm run test`,
  `npm run typecheck`, `npm run lint`, `npm run check:client-boundary` with
  zero regressions.

### Implementation Phase 3: Hotfix Release & Production Verification

- **GOAL-003:** Ship 1.16.6 and prove the fix on the live host.

| Task | Description | Ref ID | Done | Date |
| --- | --- | --- | --- | --- |
| TASK-011 | VERSION 1.16.6; release build + package (N7) | CON-005 | [ ] | |
| TASK-012 | VERIFY: receipt; .js in archive; no .mjs | REQ-001/003 | [ ] | |
| TASK-013 | APPROVAL: 🛑 artifact + checksums; upload | CON-005 | [ ] | |
| TASK-014 | VERIFY live: worker MIME + viewer (N8) | REQ-004/005 | [ ] | |
| TASK-015 | APPROVAL: 🛑 evidence; declare KL-002 resolved | - | [ ] | |

Notes:

- **N7 (TASK-011)** — bump `VERSION`; run `npm run build:release`; package
  with the production browser base:

  ```bash
  NEXT_PUBLIC_BACKEND_API_BASE_URL=https://api.pn-tanahgrogot.go.id/api/v1 \
    bash ops/scripts/cpanel-package.sh 1.16.6
  ```

  Then verify with `ops/scripts/cpanel-package.test.sh` on the archive.
- **N8 (TASK-014)** — on the live host:
  `curl -I https://test.pn-tanahgrogot.go.id/pdf.worker.min.js` must return
  `text/javascript`; open the published attachment page in a fresh session and
  confirm the viewer renders (no fallback message); login unaffected.
  The cPanel upload itself is an operator step (File Manager + Node.js
  restart, runbook §4).

## 3. Rollback Strategy

- **RBCK-001**: Revert the fix commit (`git revert`), rebuild, repackage —
  restores the previous (broken) viewer state. Only used if the new asset
  causes a novel regression; it cannot restore PDF viewing, which is already
  broken without the fix.
- **RBCK-002**: For deployment regressions, restore the operator's pre-deploy
  frontend backup via cPanel File Manager and restart the Node.js app
  (runbook §4 "Frontend replacement and rollback").

## 4. Dependencies

- **DEP-001**: `pdfjs-dist` v6.3.289 (unchanged; byte-identity test pins the
  asset to it).
- **DEP-002**: Operator access to cPanel File Manager and the Node.js app UI
  for the rollout (SSH port 22 closed on this host).

## 5. Files Affected

- **FILE-001**: `frontend/scripts/copy-pdf-worker.mjs` — emit `.js`, purge
  stale `.mjs`.
- **FILE-002**: `frontend/scripts/copy-pdf-worker.test.mjs` — new (T-1/T-3).
- **FILE-003**: `frontend/src/lib/attachment.ts` — `workerSrc` path.
- **FILE-004**: `frontend/src/lib/attachment.test.ts` — pin update
  (line 263) and the new contract assertion (TASK-003).
- **FILE-005**: `frontend/next.config.ts` — worker `Content-Type` header rule.
- **FILE-006**: `VERSION` — `1.16.6`.
- **FILE-007**: `spec/spec-feature-editor-attachment-library-picker.md` §9.1 —
  mark KL-002 resolved (doc-only, after TASK-014).

## 6. Testing Strategy & Edge Cases

- **TEST-001**: Build-script contract — running the copier emits
  `pdf.worker.min.js`, removes a stale `.mjs`, and the bytes match the
  installed pdfjs-dist worker (isolation via temp `cwd`; no repo pollution).
- **TEST-002**: Header contract — `next.config.ts` declares
  `Content-Type: text/javascript` for `/pdf.worker.min.js` before the
  `/:path*` catch-all, so the MIME does not depend on host defaults.
- **TEST-003**: Viewer contract — `workerSrc` ends with
  `/pdf.worker.min.js`; the degradation contract (AC-014) keeps passing.
- **Edge cases considered**: stale `.mjs` left in the working tree or a
  previously extracted package; pdfjs-dist upgrades changing worker bytes
  (byte-identity forces a conscious re-pin); hosts with unusual `.js`
  defaults (mitigated by the explicit header); old cached pages still
  requesting `/pdf.worker.min.mjs` (already broken; 404 is not a regression).
- **Honest limit**: the host MIME mapping itself cannot be reproduced inside
  Vitest — production verification is the curl check in TASK-014, recorded as
  evidence rather than an automated assertion.

## 7. Risks & Assumptions

- **RISK-001**: A host could serve `.js` with a non-JS MIME — mitigated by
  REQ-004's explicit app-owned header.
- **RISK-002**: Cached pages may still reference `/pdf.worker.min.mjs`
  (404 after deploy). Those sessions are already broken today; no functional
  regression.
- **RISK-003**: The byte-identity assertion couples the copied asset to the
  installed pdfjs-dist version — upgrading pdfjs-dist requires re-running the
  copier, which the build already does.
- **ASSUMPTION**: The host serves `.js` as `application/javascript` — verified
  live on 2026-09-22 against a deployed Next chunk.
