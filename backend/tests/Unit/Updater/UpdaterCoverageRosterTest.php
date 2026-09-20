<?php

declare(strict_types=1);

namespace Tests\Unit\Updater;

use PHPUnit\Framework\TestCase;

/**
 * Coverage roster for the sealed updater (audit 2026-09-19, P1).
 *
 * Every class file under packages/updater/src must be referenced by at least
 * one file under backend/tests, or be explicitly listed below as known debt.
 * A NEW class with zero test references fails this test until it either gets
 * a test or is documented as debt here with an audit note.
 *
 * Classifier is intentionally coarse: a word-boundary regex over all test
 * file contents. Comments count as references.
 */
final class UpdaterCoverageRosterTest extends TestCase
{
    /**
     * Known debt (audit 2026-09-19): updater classes with zero direct
     * references in backend/tests. They execute only through the sandbox
     * feature suite. Pay down by adding direct tests and removing entries;
     * do not add new entries without an audit note.
     *
     * 2026-09-20 pay-down: BackendProbe, OperationPersistence and
     * ReconcilePhase gained direct references via the updater-seams tests.
     */
    private const KNOWN_WITHOUT_DIRECT_REFS = [
        'V2/Phases/ActivatePhase.php',
        'V2/Phases/IdentityAssertions.php',
        'V2/Phases/ManifestReader.php',
        'V2/Phases/OperationContext.php',
        'V2/Phases/RenameBoundary.php',
        'V2/Phases/RollbackPhase.php',
        'V2/Phases/StagePhase.php',
        'V2/Phases/VerifyPhase.php',
        'V2/PostRenameAction.php',
        'V2/Support/TreeOps.php',
    ];

    public function test_every_updater_class_is_referenced_by_tests_or_listed_as_known_debt(): void
    {
        $repoRoot = dirname(__DIR__, 3).'/..';
        $srcDir = $repoRoot.'/packages/updater/src';

        $this->assertDirectoryExists($srcDir);

        $testCorpus = $this->gatherCorpus($repoRoot.'/backend/tests');

        $unlisted = [];
        foreach ($this->phpFiles($srcDir) as $file) {
            $relative = str_replace($srcDir.'/', '', $file);
            $class = pathinfo($file, PATHINFO_FILENAME);

            $referenced = preg_match('/\b'.preg_quote($class, '/').'\b/', $testCorpus) === 1;

            if (! $referenced && ! in_array($relative, self::KNOWN_WITHOUT_DIRECT_REFS, true)) {
                $unlisted[] = $relative;
            }
        }

        $this->assertSame([], $unlisted, "Updater classes with zero test references:\n - "
            .implode("\n - ", $unlisted)
            ."\nAdd a test, or list them in KNOWN_WITHOUT_DIRECT_REFS with an audit note.");
    }

    /**
     * The debt list must stay accurate in BOTH directions: entries whose file
     * vanished are stale, and entries that gained their first test reference
     * are paid-down debt that must be removed so the roster keeps reporting
     * progress (a listed class that is referenced again is a silent rot).
     */
    public function test_known_debt_list_has_no_stale_entries(): void
    {
        $repoRoot = dirname(__DIR__, 3).'/..';
        $srcDir = $repoRoot.'/packages/updater/src';
        $corpus = $this->gatherCorpus($repoRoot.'/backend/tests');

        foreach (self::KNOWN_WITHOUT_DIRECT_REFS as $relative) {
            $this->assertFileExists(
                $srcDir.'/'.$relative,
                "Stale known-debt entry: {$relative} no longer exists — remove it from the list.",
            );

            $class = pathinfo($relative, PATHINFO_FILENAME);
            $this->assertSame(
                0,
                preg_match('/\b'.preg_quote($class, '/').'\b/', $corpus),
                "Paid-down debt: {$relative} is now referenced by tests — remove it from KNOWN_WITHOUT_DIRECT_REFS.",
            );
        }
    }

    /** @return list<string> */
    private function phpFiles(string $dir): array
    {
        $files = [];
        $iterator = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($dir, \FilesystemIterator::SKIP_DOTS)
        );
        foreach ($iterator as $file) {
            if ($file->getExtension() === 'php') {
                $files[] = $file->getPathname();
            }
        }
        sort($files);

        return $files;
    }

    /**
     * All test sources except this roster itself — otherwise the debt list
     * below would count as references and the test could never fail.
     */
    private function gatherCorpus(string $testsDir): string
    {
        $corpus = '';
        foreach ($this->phpFiles($testsDir) as $file) {
            if (basename($file) === 'UpdaterCoverageRosterTest.php') {
                continue;
            }
            $corpus .= (string) file_get_contents($file)."\n";
        }

        return $corpus;
    }
}
