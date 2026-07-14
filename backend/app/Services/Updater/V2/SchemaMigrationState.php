<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

final readonly class SchemaMigrationState
{
    /**
     * @param  array<int, string>  $declaredMigrations
     * @param  array<int, string>  $appliedMigrations
     */
    public function __construct(
        public bool $migrates,
        public int $preCutoverBatch,
        public int $targetBatch,
        public array $declaredMigrations = [],
        public array $appliedMigrations = [],
    ) {}

    /**
     * @param  array<int, string>  $appliedMigrations
     */
    public function withAppliedMigrations(array $appliedMigrations): self
    {
        return new self(
            $this->migrates,
            $this->preCutoverBatch,
            $this->targetBatch,
            $this->declaredMigrations,
            $appliedMigrations,
        );
    }

    public function hasAppliedMigrations(): bool
    {
        return $this->appliedMigrations !== [];
    }

    /**
     * @return array{
     *     migrates: bool,
     *     pre_cutover_batch: int,
     *     target_batch: int,
     *     declared_migrations: array<int, string>,
     *     applied_migrations: array<int, string>
     * }
     */
    public function toArray(): array
    {
        return [
            'migrates' => $this->migrates,
            'pre_cutover_batch' => $this->preCutoverBatch,
            'target_batch' => $this->targetBatch,
            'declared_migrations' => $this->declaredMigrations,
            'applied_migrations' => $this->appliedMigrations,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     */
    public static function fromArray(array $data): self
    {
        $migrates = $data['migrates'] ?? null;
        $preCutoverBatch = $data['pre_cutover_batch'] ?? null;
        $targetBatch = $data['target_batch'] ?? null;
        $declared = $data['declared_migrations'] ?? null;
        $applied = $data['applied_migrations'] ?? null;

        if (! is_bool($migrates)
            || ! is_int($preCutoverBatch)
            || ! is_int($targetBatch)
            || $preCutoverBatch < 0
            || $targetBatch < 0
            || ! self::isCanonicalInventory($declared)
            || ! self::isCanonicalInventory($applied)
            || ($migrates && $targetBatch !== $preCutoverBatch + 1)
            || ($migrates && $declared === [])
            || (! $migrates && ($preCutoverBatch !== 0 || $targetBatch !== 0 || $declared !== [] || $applied !== []))
        ) {
            throw new ControlPlaneException('Persisted schema migration state is invalid.');
        }

        return new self($migrates, $preCutoverBatch, $targetBatch, $declared, $applied);
    }

    private static function isCanonicalInventory(mixed $value): bool
    {
        if (! is_array($value) || ! array_is_list($value)) {
            return false;
        }

        $previous = null;
        foreach ($value as $entry) {
            if (! is_string($entry)
                || ! preg_match('/^[A-Za-z0-9][A-Za-z0-9_]*$/', $entry)
                || ($previous !== null && strcmp($previous, $entry) >= 0)
            ) {
                return false;
            }
            $previous = $entry;
        }

        return true;
    }
}
