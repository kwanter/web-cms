<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Durable, append-only operation journal for the updater-v2 control plane.
 *
 * Each entry is a separate JSON file written with the write-temp -> fsync ->
 * atomic-rename pattern and lives under the control root. Because the journal
 * is keyed by operation id and never by a live-tree path, it survives every
 * live/storage rename and a crash can be reconciled deterministically by reading
 * the same operation id back.
 */
final class Journal
{
    public function __construct(
        private readonly ControlRoot $root,
        private readonly AtomicFile $files,
    ) {}

    /**
     * Append a durable phase record for an operation.
     *
     * @param  array<string, mixed>  $payload  Non-secret context (versions, build ids, ...).
     * @return string The recorded sequence id.
     *
     * @throws ControlPlaneException When the entry cannot be persisted durably.
     */
    public function append(string $operationId, string $phase, array $payload = []): string
    {
        FaultInjection::maybeThrow('before_journal:'.$phase);

        $dir = $this->root->operationJournalDir($operationId);

        if (! is_dir($dir) && ! is_link($dir) && ! @mkdir($dir, ControlRoot::REQUIRED_MODE, true) && ! is_dir($dir)) {
            throw new ControlPlaneException("Unable to create journal directory for operation {$operationId}.");
        }

        // Revalidate after create so a raced symlink at journal/<op> cannot redirect writes.
        $dir = $this->root->operationJournalDir($operationId);

        $sequence = str_pad((string) ($this->nextSequence($operationId)), 6, '0', STR_PAD_LEFT);
        $id = $sequence.'-'.$phase;
        $path = $dir.'/'.$id.'.json';

        $this->files->writeJson($path, [
            'operation_id' => $operationId,
            'sequence' => (int) $sequence,
            'phase' => $phase,
            'recorded_at' => $this->now(),
            'payload' => $payload,
        ], 0600);

        FaultInjection::recordJournalAppend();
        FaultInjection::maybeThrow('after_journal:'.$phase);

        return $id;
    }

    /**
     * Read all entries for an operation in sequence order.
     *
     * @return array<int, array<string, mixed>>
     */
    public function entries(string $operationId): array
    {
        $dir = $this->root->operationJournalDir($operationId);

        if (! is_dir($dir)) {
            return [];
        }

        $entries = [];

        foreach (glob($dir.'/*.json') ?: [] as $file) {
            $entry = $this->files->readJson($file);

            if ($entry !== null) {
                $entries[] = $entry;
            }
        }

        usort($entries, static function (array $a, array $b): int {
            return ($a['sequence'] ?? 0) <=> ($b['sequence'] ?? 0);
        });

        return $entries;
    }

    /**
     * The most recently recorded phase for an operation, or null when none.
     */
    public function latestPhase(string $operationId): ?string
    {
        $entries = $this->entries($operationId);

        if ($entries === []) {
            return null;
        }

        $last = end($entries) ?: null;

        return isset($last['phase']) ? (string) $last['phase'] : null;
    }

    /**
     * True when any entry for the operation records the given phase.
     */
    public function hasPhase(string $operationId, string $phase): bool
    {
        foreach ($this->entries($operationId) as $entry) {
            if (($entry['phase'] ?? null) === $phase) {
                return true;
            }
        }

        return false;
    }

    /**
     * Reconcile an operation's journal into a stable summary that recovery can
     * act on without re-deriving it from raw entries.
     *
     * @return array<string, mixed>
     */
    public function reconcile(string $operationId): array
    {
        $entries = $this->entries($operationId);
        $phases = array_map(static fn (array $e): string => (string) ($e['phase'] ?? ''), $entries);

        $crossedFirstRename = false;

        foreach (JournalPhase::afterFirstRename() as $phase) {
            if (in_array($phase, $phases, true)) {
                $crossedFirstRename = true;

                break;
            }
        }

        $aborted = in_array(JournalPhase::ABORTED_PRE_SWAP, $phases, true);
        $recovery = in_array(JournalPhase::RECOVERY_REQUIRED, $phases, true);

        return [
            'operation_id' => $operationId,
            'entry_count' => count($entries),
            'phases' => $phases,
            'first_phase' => $entries[0]['phase'] ?? null,
            'latest_phase' => $entries === [] ? null : (end($entries)['phase'] ?? null),
            'crossed_first_rename' => $crossedFirstRename,
            'aborted_pre_swap' => $aborted,
            'recovery_required' => $recovery,
        ];
    }

    private function nextSequence(string $operationId): int
    {
        $entries = $this->entries($operationId);

        if ($entries === []) {
            return 1;
        }

        $last = end($entries) ?: null;

        return (int) ($last['sequence'] ?? 0) + 1;
    }

    private function now(): string
    {
        return now()->toIso8601String();
    }
}
