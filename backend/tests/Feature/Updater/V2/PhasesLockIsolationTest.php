<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use PHPUnit\Framework\TestCase;

/**
 * Phase collaborators must never import lock primitives. FrontendOperationService
 * (the coordinator) is the only lock holder; phases receive an immutable
 * MutationWindow that carries no lock handles. This guards the fixed lock
 * order and the "no mutation engine" invariant against future drift.
 *
 * NOTE: PHPStan's disallowedClasses cannot be path-scoped without a third-party
 * extension, so this scan test enforces the rule instead (runs in CI).
 */
class PhasesLockIsolationTest extends TestCase
{
    public function test_phase_services_do_not_import_lock_primitives(): void
    {
        $dir = __DIR__.'/../../../../../packages/updater/src/V2/Phases';

        $this->assertDirectoryExists($dir);

        $forbidden = [
            'Illuminate\\Contracts\\Cache\\Lock',
            'Illuminate\\Contracts\\Cache\\LockTimeoutException',
            'ExternalFlock',
        ];

        $files = glob($dir.'/*.php') ?: [];
        $this->assertNotEmpty($files);

        foreach ($files as $file) {
            $source = (string) file_get_contents($file);
            foreach ($forbidden as $needle) {
                $this->assertStringNotContainsString(
                    $needle,
                    $source,
                    "{$file} references forbidden lock primitive {$needle}",
                );
            }
        }
    }
}
