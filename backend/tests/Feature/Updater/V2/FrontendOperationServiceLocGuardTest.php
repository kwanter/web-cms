<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use Tests\TestCase;

/**
 * Guards the step-10 decomposition ceiling: FrontendOperationService must stay
 * under a fixed LOC budget so a future contributor cannot silently regrow the
 * god class. Extraction is the fix; the guard only fails when the budget is
 * breached and someone must consciously justify/raise it.
 */
final class FrontendOperationServiceLocGuardTest extends TestCase
{
    private const LOC_CEILING = 1100;

    public function test_coordinator_stays_under_loc_ceiling(): void
    {
        $path = dirname(base_path()).'/packages/updater/src/V2/FrontendOperationService.php';
        $this->assertFileExists($path);

        $loc = substr_count((string) file_get_contents($path), "\n");

        $this->assertLessThan(
            self::LOC_CEILING,
            $loc,
            "FrontendOperationService is {$loc} LOC; ceiling is ".self::LOC_CEILING.'. Extract, do not add.',
        );
    }
}
