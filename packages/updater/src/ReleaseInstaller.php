<?php

namespace WebCms\Updater;

use App\Models\SystemUpdate;
use WebCms\Updater\V2\FrontendOperationService;
use WebCms\Updater\V2\PackageManifestValidator;

/**
 * Final public installer entry point.
 *
 * Per ADR-005 the legacy in-place cPanel/VPS install path is retired: V2 is the
 * only supported install mechanism. This class now routes eligible protocol-2
 * combined packages to {@see FrontendOperationService} (the single mutation
 * facade) and refuses everything else. There is no fallback install path.
 */
final class ReleaseInstaller
{
    public function install(SystemUpdate $update, string $artifactPath): void
    {
        if (! config('updater.enabled')) {
            throw new UpdaterException('Updater disabled. Set UPDATER_ENABLED=true.');
        }

        $manifest = is_array($update->getAttribute('manifest')) ? $update->getAttribute('manifest') : [];
        $packages = new PackageManifestValidator;
        // Re-check at install time so a queued job cannot bypass the gate.
        $packages->assertEligible($manifest);

        // The only supported path: combined protocol-2 two-phase frontend.
        if ($packages->requiresTwoPhaseFrontend($manifest)) {
            $this->installTwoPhaseFrontend($update, $artifactPath);

            return;
        }

        // Anything else (pure legacy packages, or a declared kind/protocol that
        // is not two-phase-eligible) has no install path. The legacy in-place
        // installer was removed in TICKET-11 (ADR-005).
        throw new UpdaterException(
            'This package is not an eligible protocol-2 combined package. The legacy in-place '
            .'installer is retired (ADR-005); publish a combined protocol-2 release and run it with '
            .'UPDATER_V2_ENABLED=true.',
        );
    }

    /**
     * Protocol-2 combined packages: stage via FrontendOperationService under the
     * fixed lock order. Never mutates live. Backend half of combined packages is
     * intentionally out of scope (normal combined-backend ownership gap).
     */
    private function installTwoPhaseFrontend(SystemUpdate $update, string $artifactPath): void
    {
        if (! (bool) config('updater.v2_enabled', false)) {
            throw new UpdaterException(
                'Package requires updater protocol 2 but UPDATER_V2_ENABLED is false; refusing before live mutation.',
            );
        }

        FrontendOperationService::fromConfig()->stage((int) $update->id, $artifactPath);
    }
}
