<?php

declare(strict_types=1);

namespace Tests\Unit\Updater;

use PHPUnit\Framework\TestCase;

/**
 * ADR-001 sealed the updater against growth. This ratchet fails when
 * packages/updater/src grows beyond the 2026-08-21 post-LegacyInterop
 * baseline. Raising the number is an explicit decision — update ADR-001
 * when you do.
 */
final class UpdaterLocRatchetTest extends TestCase
{
    private const BASELINE = 12955;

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
