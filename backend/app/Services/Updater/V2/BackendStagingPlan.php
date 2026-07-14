<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Normalized backend staging fields for bootstrap and combined manifests.
 *
 * Bootstrap packages keep their historical top-level shape. Combined packages
 * place the backend member under backend.*. This adapter gives BootstrapService
 * one strict staging contract without teaching it both array layouts.
 */
final readonly class BackendStagingPlan
{
    /**
     * @param  array<string, mixed>  $identityExtra
     */
    private function __construct(
        public string $buildId,
        public string $sourceVersion,
        public BackendOperationPurpose $purpose,
        public array $identityExtra,
    ) {}

    /**
     * @param  array<string, mixed>  $manifest
     *
     * @throws ControlPlaneException
     */
    public static function fromManifest(
        array $manifest,
        BackendOperationPurpose $purpose = BackendOperationPurpose::Bootstrap,
    ): self {
        return match ($purpose) {
            BackendOperationPurpose::Bootstrap => self::fromBootstrap($manifest),
            BackendOperationPurpose::CombinedCutover => self::fromCombined($manifest),
        };
    }

    public function stageSegment(string $operationId): string
    {
        return $this->purpose->stagePrefix().$operationId;
    }

    public function snapshotSegment(string $operationId): string
    {
        return $this->purpose->snapshotPrefix().$operationId;
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private static function fromBootstrap(array $manifest): self
    {
        $validator = new BootstrapManifest;
        $validator->validate($manifest);

        return new self(
            $validator->packageCommit($manifest),
            $validator->sourceVersion($manifest),
            BackendOperationPurpose::Bootstrap,
            [
                'source_version' => $validator->sourceVersion($manifest),
                'bootstrap_protocol' => BootstrapManifest::PROTOCOL,
                'backend_purpose' => BackendOperationPurpose::Bootstrap->value,
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $manifest
     */
    private static function fromCombined(array $manifest): self
    {
        (new PackageManifestValidator)->assertCombinedMembers($manifest);

        $backend = $manifest['backend'];
        $commit = self::requiredString($backend, 'commit');
        $checksum = self::requiredString($backend, 'checksum');
        $sourceVersion = self::requiredString($backend, 'source_version');

        return new self(
            $commit,
            $sourceVersion,
            BackendOperationPurpose::CombinedCutover,
            [
                'source_version' => $sourceVersion,
                'package_kind' => PackageManifestValidator::KIND_COMBINED,
                'backend_purpose' => BackendOperationPurpose::CombinedCutover->value,
                'backend_commit' => $commit,
                'backend_checksum' => $checksum,
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $values
     *
     * @throws ControlPlaneException
     */
    private static function requiredString(array $values, string $field): string
    {
        $value = $values[$field] ?? null;

        if (! is_string($value) || $value === '') {
            throw new ControlPlaneException(
                "Combined package backend.{$field} must be a non-empty string before staging.",
            );
        }

        return $value;
    }
}
