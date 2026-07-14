<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Validates the embedded manifest for backend-bootstrap packages.
 *
 * A backend-bootstrap manifest must declare:
 *   - package_kind: 'backend-bootstrap'
 *   - bootstrap_protocol: 1 (exact positive integer)
 *   - source_version: semver the package was built from
 *   - package_commit: full 40-char hex SHA
 *   - installs_updater_protocol: positive integer
 *   - file_inventory: non-empty array of relative paths
 *
 * The validator fails closed on any type coercion, missing field, or
 * protocol mismatch, and never proceeds to extraction without a fully
 * validated manifest.
 */
final class BootstrapManifest
{
    public const KIND = 'backend-bootstrap';

    public const PROTOCOL = 1;

    /**
     * Required fields and their type constraints.
     *
     * @var array<string, string>
     */
    private const REQUIRED_FIELDS = [
        'package_kind' => 'string',
        'bootstrap_protocol' => 'integer',
        'source_version' => 'string',
        'package_commit' => 'string',
        'installs_updater_protocol' => 'integer',
        'file_inventory' => 'array',
    ];

    /**
     * Validate a manifest array. Throws on any failure so the caller
     * never proceeds with a partially validated manifest.
     *
     * @param  array<string, mixed>  $manifest
     *
     * @throws ControlPlaneException On any validation failure.
     */
    public function validate(array $manifest): void
    {
        $this->assertRequiredFields($manifest);
        $this->assertKind($manifest);
        $this->assertProtocol($manifest);
        $this->assertSourceVersion($manifest);
        $this->assertPackageCommit($manifest);
        $this->assertUpdaterProtocol($manifest);
        $this->assertFileInventory($manifest);
        $this->assertInventorySizeFloor($manifest);
    }

    /**
     * Extract the source version from a validated manifest.
     *
     * @param  array<string, mixed>  $manifest
     */
    public function sourceVersion(array $manifest): string
    {
        return (string) ($manifest['source_version'] ?? '');
    }

    /**
     * Extract the package commit from a validated manifest.
     *
     * @param  array<string, mixed>  $manifest
     */
    public function packageCommit(array $manifest): string
    {
        return (string) ($manifest['package_commit'] ?? '');
    }

    /**
     * Extract the updater protocol version installed by this package.
     *
     * @param  array<string, mixed>  $manifest
     */
    public function installedProtocol(array $manifest): int
    {
        return (int) ($manifest['installs_updater_protocol'] ?? 0);
    }

    /**
     * Extract the file inventory from a validated manifest.
     *
     * @param  array<string, mixed>  $manifest
     * @return array<int, string>
     */
    public function fileInventory(array $manifest): array
    {
        return array_values(array_filter(
            (array) ($manifest['file_inventory'] ?? []),
            static fn ($entry): bool => is_string($entry) && $entry !== '',
        ));
    }

    /**
     * True when the manifest declares an updater protocol at or above the
     * currently required level (v2_enabled must also be true).
     *
     * @param  array<string, mixed>  $manifest
     */
    public function meetsProtocolRequirement(array $manifest): bool
    {
        $installed = $this->installedProtocol($manifest);
        $required = (int) config('updater.v2.required_protocol', 2);

        return $installed >= $required && (bool) config('updater.v2_enabled', false);
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertRequiredFields(array $manifest): void
    {
        foreach (self::REQUIRED_FIELDS as $field => $type) {
            if (! array_key_exists($field, $manifest)) {
                throw new ControlPlaneException(
                    "Bootstrap manifest missing required field: {$field}",
                );
            }

            $value = $manifest[$field];

            // Strict type check: no coercion from bools/strings/floats for integers.
            $valid = match ($type) {
                'string' => is_string($value) && $value !== '',
                'integer' => $value > 0,
                'array' => is_array($value) && $value !== [],
            };

            if (! $valid) {
                throw new ControlPlaneException(
                    "Bootstrap manifest field {$field} must be a non-empty {$type}; refusing before extraction.",
                );
            }
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertKind(array $manifest): void
    {
        if ($manifest['package_kind'] !== self::KIND) {
            throw new ControlPlaneException(
                "Bootstrap manifest declares package_kind '{$manifest['package_kind']}'; expected '".self::KIND."'.",
            );
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertProtocol(array $manifest): void
    {
        if ($manifest['bootstrap_protocol'] !== self::PROTOCOL) {
            throw new ControlPlaneException(
                "Bootstrap manifest declares bootstrap_protocol {$manifest['bootstrap_protocol']}; this runner supports exactly ".self::PROTOCOL.'.',
            );
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertSourceVersion(array $manifest): void
    {
        $version = (string) $manifest['source_version'];

        if (! preg_match('/^\d+\.\d+\.\d+([.\-][0-9A-Za-z.\-]+)?$/', $version)) {
            throw new ControlPlaneException(
                "Bootstrap manifest source_version is not valid semver: {$version}",
            );
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertPackageCommit(array $manifest): void
    {
        $commit = (string) $manifest['package_commit'];

        if (! preg_match('/^[a-f0-9]{40}$/', $commit)) {
            throw new ControlPlaneException(
                'Bootstrap manifest package_commit must be a 40-character lowercase hex SHA.',
            );
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertUpdaterProtocol(array $manifest): void
    {
        $value = $manifest['installs_updater_protocol'];

        if (! is_int($value) || $value < 1) {
            throw new ControlPlaneException(
                'Bootstrap manifest installs_updater_protocol must be a positive integer.',
            );
        }
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private function assertFileInventory(array $manifest): void
    {
        $inventory = $manifest['file_inventory'];

        if (! is_array($inventory) || $inventory === []) {
            throw new ControlPlaneException(
                'Bootstrap manifest file_inventory must be a non-empty array of relative paths.',
            );
        }

        foreach ($inventory as $entry) {
            if (! is_string($entry) || $entry === '') {
                throw new ControlPlaneException(
                    'Bootstrap manifest file_inventory entries must be non-empty strings.',
                );
            }

            if (str_starts_with($entry, '/') || str_contains($entry, '..') || str_contains($entry, "\0")) {
                throw new ControlPlaneException(
                    "Bootstrap manifest file_inventory contains unsafe path: {$entry}",
                );
            }
        }
    }

    /**
     * Reject manifest inventories smaller than the configured floor.
     * Protects against empty/stub manifests sneaking past the non-empty check.
     *
     * @param  array<string, mixed>  $manifest
     */
    private function assertInventorySizeFloor(array $manifest): void
    {
        $floor = (int) config('updater.v2.bootstrap.min_file_inventory', 10);
        $inventory = $manifest['file_inventory'];

        if (! is_array($inventory)) {
            return;
        }

        if (count($inventory) < $floor) {
            throw new ControlPlaneException(
                'Bootstrap manifest file_inventory has '.count($inventory)." entries; minimum is {$floor}.",
            );
        }
    }
}
