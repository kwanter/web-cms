<?php

declare(strict_types=1);

namespace App\Support\Scan;

/**
 * Accumulates scan findings and derives severity counts / overall status.
 *
 * Scan services hold an instance instead of reimplementing the ledger pattern.
 * Context keys are merged into the finding as top-level fields, so output
 * shapes stay identical to the previous per-service implementations.
 */
final class FindingsLedger
{
    /** @var list<array<string, mixed>> */
    private array $findings = [];

    /** @var array<string, string> Ordered severity => status mapping */
    private array $statusMap;

    private string $defaultStatus;

    private bool $assignIds;

    /**
     * @param  array<string, string>  $statusMap  Ordered severity => status (first present severity wins)
     */
    public function __construct(array $statusMap = [], string $defaultStatus = 'ok', bool $assignIds = false)
    {
        $this->statusMap = $statusMap;
        $this->defaultStatus = $defaultStatus;
        $this->assignIds = $assignIds;
    }

    /**
     * Add a finding. Extra fields (file, line, recommendation, ...) go in
     * $context and are stored as top-level keys on the finding.
     *
     * @param  array<string, mixed>  $context
     */
    public function addFinding(string $severity, string $category, string $message, array $context = []): void
    {
        $finding = array_merge([
            'severity' => $severity,
            'category' => $category,
            'message' => $message,
        ], $context, [
            'timestamp' => now()->toIso8601String(),
        ]);

        if ($this->assignIds) {
            $finding['id'] = uniqid('finding_', true);
        }

        $this->findings[] = $finding;
    }

    /**
     * All accumulated findings.
     *
     * @return list<array<string, mixed>>
     */
    public function findings(): array
    {
        return $this->findings;
    }

    /**
     * Count findings per severity. Only severities with findings appear.
     *
     * @return array<string, int>
     */
    public function countBySeverity(): array
    {
        return array_count_values(array_column($this->findings, 'severity'));
    }

    /**
     * Overall status: first severity present in the configured status map
     * wins, otherwise the default status.
     */
    public function determineStatus(): string
    {
        $counts = $this->countBySeverity();

        foreach ($this->statusMap as $severity => $status) {
            if (($counts[$severity] ?? 0) > 0) {
                return $status;
            }
        }

        return $this->defaultStatus;
    }

    /**
     * Clear all findings (start of a new scan).
     */
    public function reset(): void
    {
        $this->findings = [];
    }
}
