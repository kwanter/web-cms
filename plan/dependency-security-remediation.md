# Dependency Security Remediation

## Authorization and Scope

The user approved a separate dependency-security remediation after homepage
slider Step 0 found failing audits. Work is isolated on
`feature/dependency-security-remediation`; slider documents and application
implementation stay in their original checkout.

The user subsequently approved fixing the 17 Hooks lint findings and explicitly
requested proceeding without a checkpoint commit or push. This expands scope
to the affected frontend source and focused regression tests. Preserve
React 19, Laravel 12, Filament 4, public/admin authentication, API contracts,
application behavior, existing assertions, quality thresholds, and deployment configuration.
No exploit testing, release, deployment, remote push, or merge is authorized.

## Minimal Remediation

- Backend installed dependencies are stale relative to the committed lockfile.
  Locked Filament and HTTP Foundation already include fixes; do not update
  them unnecessarily. Target vulnerable Symfony YAML within the existing 7.4
  series, then install the committed dependency tree locally.
- Frontend: align Next.js and eslint-config-next at 16.4.3; align Vitest and
  its coverage provider at 5.0.5. Keep React and ESLint major versions unchanged.
- Update shadcn within major 4 to remove its obsolete Zod 3 dependency; refresh
  only vulnerable transitive dependency paths compatible with their parents.
- Use package-manager-generated lockfiles. Disable install lifecycle scripts
  initially and inspect changes; never use force upgrades or hand-edit locks.

## RED, GREEN, VERIFY

- [x] RED: reproduce failing audits against committed lockfiles in this worktree.
- [x] GREEN: apply targeted dependency updates; inspect resolved versions and lockfile churn.
- [x] VERIFY: npm full/production audits and Composer locked/installed audits pass without suppressions.
- [ ] VERIFY: clean dependency installation, full frontend/backend tests and coverage, typecheck, lint/static analysis, API-type/client-boundary checks, validation build, and applicable artifact checks.
- [x] REVIEW: inspect the complete diff and obtain an independent read-only review.

Dependency audit failures are the regression seam for this dependency-only
change. Existing application tests establish behavioral compatibility; do not
add tautological version tests or alter assertions to accommodate upgrades.

Evidence: `docs/audit/dependency-security-remediation-2026-10-26.md`.
Backend: 1,516 tests passed, 87.4% line coverage. Frontend: 1,433 tests passed,
77.36% line coverage. Audits report no vulnerabilities. Standard Composer
validation passes; strict validation retains the existing `@dev` warning.
Secret scanning covers synthetic canaries only. MySQL, deployment lifecycle
hooks, live-backend release builds, and production rollout remain unverified.

Current blocker after review: eslint-config-next 16.4.3 requires Hooks plugin
`^7.1.0`, while the old override pinned 7.0.1. Correcting the existing override
to 7.1.1 resolves the range conflict but exposes 17 lint errors in 12 unchanged
application files. Tests/typecheck/audits were rerun and pass, but verification
is unchecked because lint fails. Application-level remediation is now approved.
Do not disable rules, suppress findings, or
restore the incompatible pin merely to claim a green gate.

### Approved Hooks Remediation

- [x] Shared resource, pagination, and settings hooks: request lifecycle, latest options, cancellation, and loading/error regression coverage.
- [x] Authentication and translation: committed ref synchronization and external subscriptions without render-time mutations.
- [x] Collection/image/gallery forms and media selection: preserve reset boundaries and upload cleanup.
- [x] Menus and public widgets: separate initial requests from event-driven retries and pagination.
- [x] Full frontend tests/coverage, typecheck, lint, validation build, artifact checks, and fresh read-only review.

The previous independent review covers dependencies only, not the approved
application changes. No commit, push, merge, or deployment is authorized.

## Recovery and Integration

Keep this worktree separate until verification completes. No automatic merge
into the slider branch. If a dependency requires application changes or a new
major upgrade, stop and request a scoped decision. Commit only with explicit
user authorization. Remove this plan only after every verification step is
green; retain an evidence report for the integration handoff.
