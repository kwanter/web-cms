<?php

declare(strict_types=1);

namespace App\Services\Integrations;

/**
 * Typed parse result for a single SIPP schedule page fetch.
 *
 * Returned by {@see SippSyncService::parsePage()} and consumed by the
 * orchestration layer (T2) to decide whether reconciliation is safe.
 * The parser ONLY reports — it never deactivates or upserts rows.
 */
final class SippScheduleParseResult
{
    /**
     * @param  list<array<string, mixed>>  $rows  Recognized schedule rows ready for upsert.
     * @param  list<string>  $warnings  Non-fatal diagnostic warnings.
     * @param  array<string, mixed>  $markers  Detected marker metadata (table, headers, date).
     */
    public function __construct(
        public readonly array $rows,
        public readonly string $outcome,
        public readonly bool $canReconcile,
        public readonly array $warnings = [],
        public readonly array $markers = [],
    ) {}

    public function isRecognizedWithRows(): bool
    {
        return $this->outcome === self::OUTCOME_RECOGNIZED_WITH_ROWS;
    }

    public function isRecognizedEmpty(): bool
    {
        return $this->outcome === self::OUTCOME_RECOGNIZED_EMPTY;
    }

    public function isUnrecognized(): bool
    {
        return $this->outcome === self::OUTCOME_UNRECOGNIZED;
    }

    public const OUTCOME_RECOGNIZED_WITH_ROWS = 'recognized_with_rows';

    public const OUTCOME_RECOGNIZED_EMPTY = 'recognized_empty';

    public const OUTCOME_UNRECOGNIZED = 'unrecognized';
}
