<?php

declare(strict_types=1);

namespace WebCms\Updater\V2\Phases;

use WebCms\Updater\Contracts\SystemUpdateRecord;
use WebCms\Updater\V2\ControlPlaneException;
use WebCms\Updater\V2\ControlRoot;
use WebCms\Updater\V2\FrontendStageValidator;
use WebCms\Updater\V2\LayoutMap;
use WebCms\Updater\V2\SchemaMigrationState;

/**
 * Composes ManifestReader + holds dep-heavy helpers that need
 * LayoutMap, ControlRoot, or FrontendStageValidator.
 *
 * Injected into phase classes that already have those deps.
 * OperationPersistence gets ManifestReader only (it lacks LayoutMap/validator).
 */
final class OperationContext
{
    public function __construct(
        private readonly ManifestReader $reader,
        private readonly LayoutMap $layout,
        private readonly ControlRoot $controlRoot,
        private readonly FrontendStageValidator $validator,
    ) {}

    // --- ManifestReader delegation ---

    /** @return array<string, mixed> */
    public function manifest(SystemUpdateRecord $update): array
    {
        return $this->reader->manifest($update);
    }

    public function operationIdLoose(SystemUpdateRecord $update): ?string
    {
        return $this->reader->operationIdLoose($update);
    }

    public function operationId(SystemUpdateRecord $update): string
    {
        return $this->reader->operationId($update);
    }

    public function schemaState(SystemUpdateRecord $update): SchemaMigrationState
    {
        return $this->reader->schemaState($update);
    }

    /** @param string|array<int, string> $expected */
    public function assertStatus(SystemUpdateRecord $update, string|array $expected): void
    {
        $this->reader->assertStatus($update, $expected);
    }

    // --- Dep-heavy helpers ---

    public function assertV2Enabled(): void
    {
        if (! (bool) config('updater.v2_enabled', false)) {
            throw new ControlPlaneException('Updater v2 is disabled.');
        }
        if (! $this->controlRoot->isConfigured()) {
            throw new ControlPlaneException('UPDATER_CONTROL_ROOT is not configured.');
        }
    }

    public function frontendStageDir(string $operationId): string
    {
        return $this->layout->stageRootFor($operationId).'/frontend';
    }

    public function frontendRollbackDir(string $operationId): string
    {
        return $this->layout->snapshotRootFor($operationId).'/frontend';
    }

    public function buildMatches(string $treeDir, string $expected): bool
    {
        try {
            return hash_equals($expected, $this->validator->readBuildId($treeDir));
        } catch (\Throwable) {
            return false;
        }
    }
}
