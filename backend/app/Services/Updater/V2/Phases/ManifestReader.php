<?php

declare(strict_types=1);

namespace App\Services\Updater\V2\Phases;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\ControlPlaneException;
use App\Services\Updater\V2\SchemaMigrationState;

/**
 * Pure manifest readers — zero constructor deps.
 *
 * Extracted from 7 classes that each had identical private copies.
 * Safe to inject everywhere, including OperationPersistence (which lacks
 * LayoutMap / ControlRoot / FrontendStageValidator).
 */
final class ManifestReader
{
    /**
     * @return array<string, mixed>
     */
    public function manifest(SystemUpdate $update): array
    {
        $raw = $update->getAttribute('manifest');
        if (! is_array($raw)) {
            return [];
        }
        $out = [];
        foreach ($raw as $key => $value) {
            $out[(string) $key] = $value;
        }

        return $out;
    }

    public function operationIdLoose(SystemUpdate $update): ?string
    {
        $manifest = $this->manifest($update);
        $id = $manifest['operation_id'] ?? null;

        return is_string($id) && $id !== '' ? $id : null;
    }

    /**
     * Strict variant — throws ControlPlaneException if operation_id is missing.
     */
    public function operationId(SystemUpdate $update): string
    {
        $id = $this->operationIdLoose($update);
        if ($id === null) {
            throw new ControlPlaneException('Update has no operation_id.');
        }

        return $id;
    }

    public function schemaState(SystemUpdate $update): SchemaMigrationState
    {
        $state = $this->manifest($update)['schema_migration_state'] ?? null;
        if (! is_array($state)) {
            throw new ControlPlaneException('Durable schema migration state is missing.');
        }

        return SchemaMigrationState::fromArray($state);
    }

    /**
     * @param  string|array<int, string>  $expected
     */
    public function assertStatus(SystemUpdate $update, string|array $expected): void
    {
        $expectedList = is_array($expected) ? $expected : [$expected];
        if (! in_array((string) $update->status, $expectedList, true)) {
            $list = implode(' or ', $expectedList);
            throw new ControlPlaneException("Update status is {$update->status}; expected {$list}.");
        }
    }
}
