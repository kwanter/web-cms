<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Fail-closed package kind / updater-protocol checks for combined releases.
 *
 * Protocol fields are never coerced from booleans/strings/floats. A combined
 * package is eligible only with the exact supported two-phase requirement and
 * enabled v2 capability; it never falls through to legacy cPanel/VPS install.
 * backend-bootstrap is never classified as a frontend two-phase package.
 */
final class PackageManifestValidator
{
    public const KIND_COMBINED = 'combined';

    public const KIND_BACKEND_BOOTSTRAP = 'backend-bootstrap';

    /**
     * @param  array<string, mixed>  $manifest
     *
     * @throws ControlPlaneException
     */
    public function assertEligible(array $manifest): void
    {
        $kind = $this->kind($manifest);
        $required = $this->requiredProtocol($manifest);
        $v2Enabled = (bool) config('updater.v2_enabled', false);
        $supported = (int) config('updater.v2.required_protocol', 2);

        // Pure legacy package: no kind and no protocol field.
        if ($kind === null) {
            if ($required !== null) {
                throw new ControlPlaneException(
                    'Package declares requires_updater_protocol without package_kind; refusing before extraction.',
                );
            }

            return;
        }

        if (! in_array($kind, [self::KIND_COMBINED, self::KIND_BACKEND_BOOTSTRAP], true)) {
            throw new ControlPlaneException("Unknown package_kind '{$kind}'; refusing before extraction.");
        }

        if ($kind === self::KIND_COMBINED) {
            if ($required === null) {
                throw new ControlPlaneException(
                    'Combined packages must declare requires_updater_protocol as a positive integer; refusing before extraction.',
                );
            }

            if ($required !== $supported) {
                throw new ControlPlaneException(
                    "Combined package requires updater protocol {$required}; this installation supports exactly {$supported}.",
                );
            }

            if (! $v2Enabled) {
                throw new ControlPlaneException(
                    'Combined package requires updater protocol '.$supported.' but UPDATER_V2_ENABLED is false; refusing before extraction or live mutation.',
                );
            }

            $this->assertCombinedMembers($manifest);

            return;
        }

        // backend-bootstrap: not a frontend two-phase package; T08 owns install.
        throw new ControlPlaneException(
            'backend-bootstrap packages are not installed by the frontend two-phase updater; use the isolated bootstrap runner (T08).',
        );
    }

    /**
     * True only for combined packages with the exact supported protocol and v2 on.
     *
     * @param  array<string, mixed>  $manifest
     */
    public function requiresTwoPhaseFrontend(array $manifest): bool
    {
        if ($this->kind($manifest) !== self::KIND_COMBINED) {
            return false;
        }

        $required = $this->requiredProtocol($manifest);
        $supported = (int) config('updater.v2.required_protocol', 2);

        return $required === $supported && (bool) config('updater.v2_enabled', false);
    }

    /**
     * Validate the combined manifest's member blocks and the backend rollback
     * gating fields. Called from {@see assertEligible()} for combined packages
     * so rejection happens before extraction, never after staging.
     *
     * Required for package_kind=combined:
     *   - frontend: non-empty member block (array)
     *   - backend: non-empty member block (array)
     *   - backend.rollback_safe: strict boolean true (atomic cutover only)
     *   - backend.migrates: strict boolean (present)
     *   - backend.migration_inventory: non-empty array of relative migration
     *     paths, required only when backend.migrates === true
     *
     * @param  array<string, mixed>  $manifest
     *
     * @throws ControlPlaneException
     */
    public function assertCombinedMembers(array $manifest): void
    {
        foreach (['frontend', 'backend'] as $member) {
            $block = $manifest[$member] ?? null;

            if (! is_array($block) || $block === []) {
                throw new ControlPlaneException(
                    "Combined package manifest missing required member block: {$member}; refusing before extraction.",
                );
            }
        }

        $frontend = $manifest['frontend'];
        $backend = $manifest['backend'];

        $this->assertCommit($frontend, 'frontend');
        $this->assertChecksum($frontend, 'frontend');
        $this->assertRequiredString($frontend, 'build_id', 'frontend');
        $this->assertSafeInventory($frontend, 'inventory', 'frontend');
        $this->assertCommit($backend, 'backend');
        $this->assertChecksum($backend, 'backend');
        $this->assertRequiredString($backend, 'source_version', 'backend');
        $this->assertSafeInventory($backend, 'inventory', 'backend');

        if (($backend['rollback_safe'] ?? null) !== true) {
            throw new ControlPlaneException(
                'Combined package backend.rollback_safe must be true to use the atomic cutover flow; ship an additive release or request a manual cutover.',
            );
        }

        if (! array_key_exists('migrates', $backend) || ! is_bool($backend['migrates'])) {
            throw new ControlPlaneException(
                'Combined package backend.migrates must be a boolean; refusing before extraction.',
            );
        }

        if ($backend['migrates'] === true) {
            $this->assertMigrationInventory($backend);
        }
    }

    /**
     * @param  array<string, mixed>  $member
     *
     * @throws ControlPlaneException
     */
    private function assertCommit(array $member, string $memberName): void
    {
        $commit = $this->assertRequiredString($member, 'commit', $memberName);

        if (! preg_match('/^[a-f0-9]{40}$/', $commit)) {
            throw new ControlPlaneException(
                "Combined package {$memberName}.commit must be a 40-character lowercase hex SHA.",
            );
        }
    }

    /**
     * @param  array<string, mixed>  $member
     *
     * @throws ControlPlaneException
     */
    private function assertChecksum(array $member, string $memberName): void
    {
        $checksum = $this->assertRequiredString($member, 'checksum', $memberName);

        if (! preg_match('/^[a-f0-9]{64}$/', $checksum)) {
            throw new ControlPlaneException(
                "Combined package {$memberName}.checksum must be a 64-character lowercase SHA-256 digest.",
            );
        }
    }

    /**
     * @param  array<string, mixed>  $member
     *
     * @throws ControlPlaneException
     */
    private function assertRequiredString(array $member, string $field, string $memberName): string
    {
        $value = $member[$field] ?? null;

        if (! is_string($value) || $value === '') {
            throw new ControlPlaneException(
                "Combined package {$memberName}.{$field} must be a non-empty string; refusing before extraction.",
            );
        }

        return $value;
    }

    /**
     * @param  array<string, mixed>  $member
     *
     * @throws ControlPlaneException
     */
    private function assertSafeInventory(array $member, string $field, string $memberName): void
    {
        $inventory = $member[$field] ?? null;

        if (! is_array($inventory) || $inventory === []) {
            throw new ControlPlaneException(
                "Combined package {$memberName}.{$field} must be a non-empty array of relative paths.",
            );
        }

        foreach ($inventory as $entry) {
            if (! is_string($entry) || $entry === '') {
                throw new ControlPlaneException(
                    "Combined package {$memberName}.{$field} entries must be non-empty strings.",
                );
            }

            if (str_starts_with($entry, '/') || str_contains($entry, '..') || str_contains($entry, "\0")) {
                throw new ControlPlaneException(
                    "Combined package {$memberName}.{$field} contains unsafe path: {$entry}",
                );
            }
        }
    }

    /**
     * @param  array<string, mixed>  $backend
     *
     * @throws ControlPlaneException
     */
    private function assertMigrationInventory(array $backend): void
    {
        $inventory = $backend['migration_inventory'] ?? null;

        if (! is_array($inventory) || $inventory === []) {
            throw new ControlPlaneException(
                'Combined package backend.migrates is true but migration_inventory is missing or empty; refusing before extraction.',
            );
        }

        foreach ($inventory as $entry) {
            if (! is_string($entry) || $entry === '') {
                throw new ControlPlaneException(
                    'Combined package backend.migration_inventory must be an array of non-empty migration file paths.',
                );
            }

            if (str_starts_with($entry, '/') || str_contains($entry, '..') || str_contains($entry, "\0")) {
                throw new ControlPlaneException(
                    "Combined package backend.migration_inventory contains unsafe path: {$entry}",
                );
            }
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    public function kind(array $manifest): ?string
    {
        if (! array_key_exists('package_kind', $manifest)) {
            return null;
        }

        $kind = $manifest['package_kind'];

        if (! is_string($kind) || $kind === '') {
            throw new ControlPlaneException('package_kind must be a non-empty string when present.');
        }

        return $kind;
    }

    /**
     * Strict protocol parse: only positive integers (not bool/string/float/zero/negative).
     *
     * @param  array<string, mixed>  $manifest
     */
    public function requiredProtocol(array $manifest): ?int
    {
        $key = array_key_exists('requires_updater_protocol', $manifest)
            ? 'requires_updater_protocol'
            : (array_key_exists('installs_updater_protocol', $manifest) ? 'installs_updater_protocol' : null);

        if ($key === null) {
            return null;
        }

        $value = $manifest[$key];

        if (is_bool($value) || is_string($value) || is_float($value) || $value === null) {
            throw new ControlPlaneException(
                "{$key} must be a positive integer; refusing before extraction.",
            );
        }

        if (! is_int($value) || $value < 1) {
            throw new ControlPlaneException(
                "{$key} must be a positive integer; refusing before extraction.",
            );
        }

        return $value;
    }
}
