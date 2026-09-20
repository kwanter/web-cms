<?php

declare(strict_types=1);

namespace Tests\Unit\Updater;

use PHPUnit\Framework\TestCase;

/**
 * ADR-001 sealed the updater against growth. This ratchet fails when
 * packages/updater/src grows beyond the baseline. Raising the number is an
 * explicit decision — justify it via an ADR when you do.
 *
 * Baseline history:
 *  - 12955 (2026-08-21): post-LegacyInterop.
 *  - 13036 (2026-09-18): +81 for ArtifactVerifier::verifyManifestMatchesArtifact
 *    (TICKET-04 / ADR-005) — authenticate the routing manifest against the
 *    signed in-tarball copy. A deliberate, security-motivated addition.
 *  - 12340 (2026-09-18): −696 for TICKET-11 (ADR-005) — removed the legacy
 *    in-place install/rollback path (ReleaseInstaller legacy methods,
 *    RollbackManager, BackupManager, SmokeTester). Baseline ratcheted down.
 *  - 12426 (2026-09-19): +86 for Contracts ports (SystemUpdateRecord,
 *    SystemUpdateRepository, OperatorIdentity, OperatorResolver,
 *    RequestSigner) — ADR-001 next-step #5 (sever App\ coupling).
 *    Interface-only additions; no behavior change.
 *  - 12427 (2026-09-19): +1 for Task 2 pattern proof — OperationPersistence
 *    migrated to the contract ports (SystemUpdateRepository lookup + record
 *    interface replace the App\Models import). No behavior change.
 *  - 12420 (2026-09-19): −7 for the port-migration follow-up ("finish port
 *    migration": installer, bootstrap, operator resolver) — mechanical
 *    App\ → Contracts swaps trimmed lines.
 *  - 12477 (2026-09-19): +57 for NonceProvenance move in-package (T3) — the
 *    cutover provenance class leaves App\Support\Updater for
 *    WebCms\Updater\V2 (same static API; sign/validate bytes unchanged; lands
 *    at 85 lines after dropping a redundant same-namespace import), while
 *    BackendProbe's hand-rolled header builders (−27) move behind the injected
 *    RequestSigner port and NonceAuthority drops its App\ import (−1).
 *  - 12513 (2026-09-19): +36 for UpdaterServiceProvider (T4) — the package
 *    ships fail-fast defaults for the three contract ports and registers via
 *    composer extra.laravel.providers; the host app overrides all three
 *    (ADR-001 next-step #5). Behavior-preserving.
 *  - 12540 (2026-09-20): +27 for contract hardening (review round) —
 *    RequestSigner::SCHEME_LEGACY moves the scheme vocabulary into the
 *    contract, and SystemUpdateRepository/OperatorResolver become
 *    constructor-injected (OperationPersistence, ReconcilePhase,
 *    BootstrapService, NonceAuthority; FrontendOperationService composition
 *    root) instead of app()-resolved at use sites.
 */
final class UpdaterLocRatchetTest extends TestCase
{
    private const BASELINE = 12540;

    public function test_updater_source_does_not_grow(): void
    {
        $src = dirname(__DIR__, 3).'/../packages/updater/src';
        $this->assertDirectoryExists($src);

        $loc = 0;
        $files = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(
            $src,
            \FilesystemIterator::SKIP_DOTS
        ));
        foreach ($files as $file) {
            if ($file->getExtension() === 'php') {
                $loc += count(file($file->getPathname()) ?: []);
            }
        }

        $this->assertLessThanOrEqual(
            self::BASELINE,
            $loc,
            "packages/updater/src grew to {$loc} LOC (baseline ".self::BASELINE
            .'). Updater is sealed per ADR-001 — shrink or justify via ADR update.'
        );
    }
}
