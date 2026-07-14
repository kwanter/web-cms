<?php

declare(strict_types=1);

namespace Tests\Feature\Updater\V2;

use App\Services\Updater\V2\AtomicFile;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\ControlRoot;
use App\Services\Updater\V2\DirectoryIdentity;
use App\Services\Updater\V2\DirectoryRole;
use App\Services\Updater\V2\Journal;
use App\Services\Updater\V2\JournalPhase;
use App\Services\Updater\V2\RecoveryMarker;
use Tests\TestCase;

class JournalIdentityTest extends TestCase
{
    private string $sandbox;

    private ControlRoot $root;

    protected function setUp(): void
    {
        parent::setUp();
        $this->sandbox = sys_get_temp_dir().'/updater-v2-journal-'.bin2hex(random_bytes(4));
        @mkdir($this->sandbox, 0700, true);
        $this->root = new ControlRoot($this->sandbox.'/control');
        $this->root->ensure();
    }

    protected function tearDown(): void
    {
        $this->rmrf($this->sandbox);
        parent::tearDown();
    }

    public function test_journal_appends_durable_phase_records_in_order(): void
    {
        $journal = new Journal($this->root, new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));

        $journal->append($op, JournalPhase::PREFLIGHTED, ['build' => 'abc']);
        $journal->append($op, JournalPhase::STAGE_VALIDATED);

        $entries = $journal->entries($op);

        $this->assertCount(2, $entries);
        $this->assertSame(JournalPhase::STAGE_VALIDATED, $journal->latestPhase($op));
        $this->assertTrue($journal->hasPhase($op, JournalPhase::PREFLIGHTED));
        $this->assertFalse($journal->hasPhase($op, JournalPhase::COMPLETED));
    }

    public function test_journal_reconcile_detects_first_rename_crossing(): void
    {
        $journal = new Journal($this->root, new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));

        $journal->append($op, JournalPhase::PREFLIGHTED);
        $journal->append($op, JournalPhase::BEFORE_LIVE_TO_SNAPSHOT);
        $journal->append($op, JournalPhase::LIVE_MOVED_TO_SNAPSHOT);

        $summary = $journal->reconcile($op);

        $this->assertTrue($summary['crossed_first_rename']);
        $this->assertFalse($summary['aborted_pre_swap']);
        $this->assertSame(JournalPhase::LIVE_MOVED_TO_SNAPSHOT, $summary['latest_phase']);
    }

    public function test_journal_and_identity_survive_a_live_rename(): void
    {
        $journal = new Journal($this->root, new AtomicFile);
        $identity = new DirectoryIdentity(new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));
        $build = 'build-'.bin2hex(random_bytes(3));

        $live = $this->sandbox.'/web-cms/live';
        @mkdir($live, 0700, true);

        $journal->append($op, JournalPhase::PREFLIGHTED);
        $identity->record($live, DirectoryRole::Live, $op, $build);

        $journalSnapshot = $this->root->operationJournalDir($op);
        $entriesBefore = count(glob($journalSnapshot.'/*.json') ?: []);

        // Simulate the live-to-snapshot rename. The journal (op-keyed, under the
        // control root) is untouched; the identity marker travels with the tree.
        $snapshot = $this->sandbox.'/web-cms/snapshot';
        @rename($live, $snapshot);

        $entriesAfter = count(glob($journalSnapshot.'/*.json') ?: []);
        $this->assertSame($entriesBefore, $entriesAfter, 'journal entries must be unaffected by a live rename');

        $identified = $identity->identify($snapshot);
        $this->assertSame($op, $identified['operation_id'] ?? null);
        $this->assertSame($build, $identified['build_id'] ?? null);
        $this->assertSame(DirectoryRole::Live->value, $identified['role'] ?? null);

        $identity->assertRole($snapshot, DirectoryRole::Live);
        $identity->assertOperation($snapshot, $op);
        $identity->assertBuild($snapshot, $build);
    }

    public function test_identity_assert_intact_detects_tampering(): void
    {
        $identity = new DirectoryIdentity(new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));
        $tree = $this->sandbox.'/tree';
        @mkdir($tree, 0700, true);

        $identity->record($tree, DirectoryRole::Stage, $op, 'build-1');
        $identity->assertIntact($tree);

        $marker = $identity->markerPath($tree);
        $payload = json_decode((string) file_get_contents($marker), true);
        $payload['build_id'] = 'tampered-build';
        file_put_contents($marker, json_encode($payload));

        $this->expectException(ControlPlaneException::class);
        $identity->assertIntact($tree);
    }

    public function test_identity_assert_role_fails_on_mismatch(): void
    {
        $identity = new DirectoryIdentity(new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));
        $tree = $this->sandbox.'/tree';
        @mkdir($tree, 0700, true);

        $identity->record($tree, DirectoryRole::Stage, $op, 'build-1');

        $this->expectException(ControlPlaneException::class);
        $identity->assertRole($tree, DirectoryRole::Live);
    }

    public function test_recovery_marker_marks_and_clears(): void
    {
        $markers = new RecoveryMarker($this->root, new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));

        $this->assertFalse($markers->isRequired($op));

        $markers->markRequired($op, ['reason' => 'compensation_failed']);

        $this->assertTrue($markers->isRequired($op));

        $markers->clear($op);

        $this->assertFalse($markers->isRequired($op));
    }

    public function test_identity_record_is_idempotent_for_identical_payload(): void
    {
        $identity = new DirectoryIdentity(new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));
        $tree = $this->sandbox.'/tree-idem';
        @mkdir($tree, 0700, true);

        $first = $identity->record($tree, DirectoryRole::Live, $op, 'build-1');
        $second = $identity->record($tree, DirectoryRole::Live, $op, 'build-1');

        $this->assertSame($first, $second);
        $this->assertSame('build-1', $identity->identify($tree)['build_id'] ?? null);
    }

    public function test_identity_record_refuses_to_overwrite_a_different_established_identity(): void
    {
        $identity = new DirectoryIdentity(new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));
        $tree = $this->sandbox.'/tree-overwrite';
        @mkdir($tree, 0700, true);

        $identity->record($tree, DirectoryRole::Live, $op, 'build-1');

        $this->expectException(ControlPlaneException::class);
        $identity->record($tree, DirectoryRole::Stage, $op, 'build-2');
    }

    public function test_identity_record_is_atomically_no_clobber_under_contention(): void
    {
        $identity = new DirectoryIdentity(new AtomicFile);
        $opA = 'op-'.bin2hex(random_bytes(4));
        $opB = 'op-'.bin2hex(random_bytes(4));
        $tree = $this->sandbox.'/tree-race';
        @mkdir($tree, 0700, true);

        // Simulate a concurrent winner by exclusive-creating the marker first.
        $files = new AtomicFile;
        $path = $identity->markerPath($tree);
        $files->writeJson($path, [
            'operation_id' => $opA,
            'role' => DirectoryRole::Live->value,
            'build_id' => 'build-a',
            'digest' => hash('sha256', $opA.'|live|build-a'),
            'recorded_at' => now()->toIso8601String(),
            'extra' => [],
        ], 0600, exclusive: true);

        $this->expectException(ControlPlaneException::class);
        $identity->record($tree, DirectoryRole::Stage, $opB, 'build-b');
    }

    public function test_journal_append_rejects_symlinked_phase_json_file(): void
    {
        $journal = new Journal($this->root, new AtomicFile);
        $op = 'op-'.bin2hex(random_bytes(4));

        $journal->append($op, JournalPhase::PREFLIGHTED);
        $dir = $this->root->operationJournalDir($op);
        $entries = glob($dir.'/*.json') ?: [];
        $this->assertNotEmpty($entries);
        $phaseFile = $entries[0];

        $escape = $this->sandbox.'/escape-phase.json';
        file_put_contents($escape, '{}');
        @unlink($phaseFile);

        if (@symlink($escape, $phaseFile) === false) {
            $this->markTestSkipped('symlink creation unavailable on this host.');
        }

        // Re-append writes a new sequence file; force write through the same path
        // by overwriting via AtomicFile to prove symlink destinations fail closed.
        $this->expectException(ControlPlaneException::class);
        (new AtomicFile)->writeJson($phaseFile, ['phase' => 'tampered']);
    }

    private function rmrf(string $path): void
    {
        if (! is_dir($path) || is_link($path)) {
            @unlink($path);

            return;
        }

        foreach (scandir($path) ?: [] as $entry) {
            if ($entry === '.' || $entry === '..') {
                continue;
            }
            $child = $path.'/'.$entry;
            is_dir($child) && ! is_link($child) ? $this->rmrf($child) : @unlink($child);
        }

        @rmdir($path);
    }
}
