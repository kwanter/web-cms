<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Immutable operation/directory identity markers attached to live, stage,
 * snapshot, and quarantine trees.
 *
 * Each marker binds a tree to a specific operation id, role, and build id and
 * carries a digest so a renamed tree can be re-identified after a crash without
 * relying on its filesystem path. The marker is written durably and never
 * overwritten; a tree whose marker changed, is missing, or does not match the
 * journaled identity is treated as ambiguous and aborts to recovery.
 */
final class DirectoryIdentity
{
    public function __construct(private readonly AtomicFile $files) {}

    /**
     * Record an immutable identity marker at the root of a tree.
     *
     * Creation is write-once: if a marker already exists it is accepted only when
     * it is the identical operation/role/build/digest record (idempotent re-verify).
     * Any other established identity is never overwritten.
     *
     * @param  array<string, mixed>  $extra  Additional non-secret context.
     * @return string The absolute marker path.
     *
     * @throws ControlPlaneException When the tree is missing, the marker cannot be
     *                               written, or an established identity differs.
     */
    public function record(string $treeDir, DirectoryRole $role, string $operationId, string $buildId, array $extra = []): string
    {
        if (! is_dir($treeDir)) {
            throw new ControlPlaneException('Cannot record identity for a missing tree: '.$treeDir);
        }

        $path = $this->markerPath($treeDir);
        $digest = $this->digest($operationId, $role, $buildId);
        $existing = $this->files->readJson($path);

        if ($existing !== null) {
            if ($this->isIdentical($existing, $operationId, $role, $buildId, $digest)) {
                return $path;
            }

            throw new ControlPlaneException(
                'Directory identity already established for '.$treeDir.'; refusing to overwrite.',
            );
        }

        $record = [
            'operation_id' => $operationId,
            'role' => $role->value,
            'build_id' => $buildId,
            'digest' => $digest,
            'path' => rtrim($treeDir, '/'),
            'recorded_at' => $this->now(),
            'extra' => $extra,
        ];

        try {
            // Atomic no-clobber create so two concurrent processes cannot both
            // establish different identities on the same tree.
            $this->files->writeJson($path, $record, 0600, exclusive: true);
        } catch (ControlPlaneException $e) {
            // Another process may have won the exclusive create between our
            // read and write. Re-read and accept only an identical record.
            $race = $this->files->readJson($path);

            if ($race !== null && $this->isIdentical($race, $operationId, $role, $buildId, $digest)) {
                return $path;
            }

            throw new ControlPlaneException(
                'Directory identity already established for '.$treeDir.'; refusing to overwrite.',
                0,
                $e,
            );
        }

        return $path;
    }

    /**
     * Read a tree's identity marker, or null when none is present.
     *
     * @return array<string, mixed>|null
     */
    public function identify(string $treeDir): ?array
    {
        return $this->files->readJson($this->markerPath($treeDir));
    }

    /**
     * Capture an existing immutable marker exactly, or create + fsync a new one.
     *
     * Used at claim to bind the prior live tree: if a prior-release marker is
     * already present, its exact full record (operation/role/build/digest) is
     * returned without requiring its operation id to match anything. If no
     * marker exists, an immutable one is written and returned. Never overwrites
     * an established identity; never relies on BUILD_ID-only synthetic hashes.
     *
     * @param  array<string, mixed>  $extra
     * @return array<string, mixed>
     *
     * @throws ControlPlaneException When the tree is missing or a marker cannot be written.
     */
    public function captureOrCreate(string $treeDir, DirectoryRole $role, string $operationId, string $buildId, array $extra = []): array
    {
        if (! is_dir($treeDir)) {
            throw new ControlPlaneException('Cannot capture identity for a missing tree: '.$treeDir);
        }

        $existing = $this->files->readJson($this->markerPath($treeDir));

        if ($existing !== null) {
            // Exact-record capture of a prior-release marker; never overwrite.
            // Annotate path for receipt comparison without mutating disk marker.
            $existingPath = $existing['path'] ?? '';
            if (! is_string($existingPath) || $existingPath === '') {
                $existing['path'] = rtrim($treeDir, '/');
            }

            return $existing;
        }

        $this->record($treeDir, $role, $operationId, $buildId, $extra);
        $created = $this->files->readJson($this->markerPath($treeDir));

        if ($created === null) {
            throw new ControlPlaneException('Failed to read identity marker after creation: '.$treeDir);
        }

        return $created;
    }

    /**
     * Exact-record comparison: role, build, digest, and (when required) operation.
     *
     * @param  array<string, mixed>|null  $expected
     */
    public function matchesRecord(string $treeDir, ?array $expected, bool $requireIntact = true): bool
    {
        if ($expected === null || $expected === []) {
            return false;
        }

        try {
            $identity = $this->require($treeDir);

            if ($requireIntact) {
                $this->assertIntact($treeDir);
            }

            foreach (['role', 'build_id', 'digest'] as $field) {
                if (! hash_equals((string) ($expected[$field] ?? ''), (string) ($identity[$field] ?? ''))) {
                    return false;
                }
            }

            foreach (['operation_id', 'path'] as $field) {
                if (array_key_exists($field, $expected)
                    && ! hash_equals((string) $expected[$field], (string) ($identity[$field] ?? ''))) {
                    return false;
                }
            }

            return true;
        } catch (ControlPlaneException) {
            return false;
        }
    }

    public function assertRole(string $treeDir, DirectoryRole $expected): void
    {
        $identity = $this->require($treeDir);

        if (($identity['role'] ?? null) !== $expected->value) {
            throw new ControlPlaneException(
                'Tree role mismatch for '.$treeDir.': expected '.$expected->value
                .', found '.(string) ($identity['role'] ?? 'unknown'),
            );
        }
    }

    public function assertOperation(string $treeDir, string $operationId): void
    {
        $identity = $this->require($treeDir);

        if (! hash_equals((string) $operationId, (string) ($identity['operation_id'] ?? ''))) {
            throw new ControlPlaneException('Tree operation mismatch for '.$treeDir.'.');
        }
    }

    public function assertBuild(string $treeDir, string $buildId): void
    {
        $identity = $this->require($treeDir);

        if (! hash_equals((string) $buildId, (string) ($identity['build_id'] ?? ''))) {
            throw new ControlPlaneException('Tree build-id mismatch for '.$treeDir.'.');
        }
    }

    /**
     * Assert the marker's digest still matches its recorded fields, detecting
     * any tampering or partial rewrite after a crash.
     *
     * @throws ControlPlaneException When the marker is missing or tampered.
     */
    public function assertIntact(string $treeDir): void
    {
        $identity = $this->require($treeDir);

        $expected = $this->digest((string) ($identity['operation_id'] ?? ''), DirectoryRole::tryFrom((string) ($identity['role'] ?? '')) ?? DirectoryRole::Live, (string) ($identity['build_id'] ?? ''));

        if (! hash_equals($expected, (string) ($identity['digest'] ?? ''))) {
            throw new ControlPlaneException('Tree identity marker is not intact for '.$treeDir.'.');
        }
    }

    public function markerPath(string $treeDir): string
    {
        $name = (string) config('updater.v2.identity_marker', '.updater-v2-identity.json');

        if ($name === '' || str_contains($name, '/') || str_contains($name, '\\') || str_contains($name, "\0") || $name === '.' || $name === '..') {
            throw new ControlPlaneException('Unsafe identity marker name configured.');
        }

        return rtrim($treeDir, '/').'/'.$name;
    }

    /**
     * @return array<string, mixed>
     *
     * @throws ControlPlaneException When the marker is missing.
     */
    private function require(string $treeDir): array
    {
        $identity = $this->identify($treeDir);

        if ($identity === null) {
            throw new ControlPlaneException('Tree has no identity marker: '.$treeDir);
        }

        return $identity;
    }

    /**
     * @param  array<string, mixed>  $existing
     */
    private function isIdentical(array $existing, string $operationId, DirectoryRole $role, string $buildId, string $digest): bool
    {
        return hash_equals((string) $operationId, (string) ($existing['operation_id'] ?? ''))
            && ($existing['role'] ?? null) === $role->value
            && hash_equals((string) $buildId, (string) ($existing['build_id'] ?? ''))
            && hash_equals($digest, (string) ($existing['digest'] ?? ''));
    }

    private function digest(string $operationId, DirectoryRole $role, string $buildId): string
    {
        return hash('sha256', $operationId.'|'.$role->value.'|'.$buildId);
    }

    private function now(): string
    {
        return now()->toIso8601String();
    }
}
