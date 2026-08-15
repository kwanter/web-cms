# Updater Subsystem

**Status: sealed subsystem — no new features, no file-splitting refactors without full deploy-pipeline testing.**

## What this is

Self-deployment cutover system. Swaps the CMS's own backend + frontend trees from signed GitHub releases via the Filament `CutoverControl` page and `/admin/cutover/*` routes. Deployed to cPanel shared hosting.

Gated by `UPDATER_ENABLED` env var. Set `false` in dev/test.

## Scale

~13,000 LOC across V1 + V2. For comparison, the rest of the backend application is ~16,000 LOC. This subsystem is ~45% of the codebase by volume.

## Structure

```
Updater/  (namespace WebCms\Updater)
├── Top-level artifact pipeline (ex-V1, still the V2 entry tools)
│   ├── ArtifactDownloader.php
│   ├── ArtifactVerifier.php
│   ├── BackupManager.php
│   ├── GitHubReleaseClient.php
│   ├── ReleaseInstaller.php
│   ├── RollbackManager.php
│   ├── SmokeTester.php
│   ├── UpdaterException.php
│   └── VersionChecker.php
└── V2/ (cutover control plane)
    ├── BootstrapService.php      (1,042 LOC — god class: bootstrapping, journaling, phase orchestration)
    ├── NonceAuthority.php        (991 LOC — nonce generation, validation, provenance)
    ├── FrontendOperationService.php (938 LOC — frontend tree-swap)
    ├── Phases/
    │   ├── StagePhase.php        (760 LOC)
    │   ├── ReconcilePhase.php    (720 LOC)
    │   ├── ActivatePhase.php     (539 LOC)
    │   ├── RollbackPhase.php     (456 LOC)
    │   └── VerifyPhase.php       (318 LOC)
    └── ... (30+ supporting classes)

LegacyInterop has zero production callers (retained 2026-08-15 only because its test suite is still live; candidate for round-7 deletion with the test).
```

## Trust surface

- Filesystem rename/symlink (atomic tree swaps)
- `exec()` for tar verification (shell-whitelisted, argv arrays)
- GitHub fetch (authenticated via PAT)
- Symfony `Process` for subprocess management
- Bootstrap file manipulation

## Test coverage

Tests live in `tests/Feature/Updater/` and `tests/Unit/Updater/`. Key suites:
- `V2/CutoverHttpTest.php` — end-to-end cutover HTTP flow
- `V2/BootstrapServiceStagingTest.php` — staging phase
- `V2/NonceAuthorityTest.php` — nonce lifecycle
- `V2/PhasesLockIsolationTest.php` — phase locking
- `CpanelReleaseInstallerTest.php` — V1 installer on cPanel driver
- `Filament/CutoverControlTest.php` — Filament UI integration

## Decision context

See `docs/adr-001-updater-scope.md` for the ongoing evaluation of simpler deploy alternatives.

## Ops documentation

- `ops/UPDATE-SYSTEM.md` — full ops runbook
- `config/updater.php` — configuration reference
