<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Durable recovery markers in the external control root.
 *
 * When a rename pair or its compensation cannot complete, the control plane
 * writes a recovery marker keyed by operation id so a later File Manager
 * recovery sequence can reconcile exactly that operation. Markers live outside
 * the live tree, so they persist across renames and survive a Node stop/start.
 */
final class RecoveryMarker
{
    public const STATUS_RECOVERY_REQUIRED = 'recovery_required';

    public const STATUS_RECOVERED = 'recovered';

    public function __construct(
        private readonly ControlRoot $root,
        private readonly AtomicFile $files,
    ) {}

    /**
     * Mark an operation as requiring manual recovery.
     *
     * @param  array<string, mixed>  $context  Non-secret identities and reason.
     *
     * @throws ControlPlaneException When the marker cannot be persisted.
     */
    public function markRequired(string $operationId, array $context = []): void
    {
        FaultInjection::maybeThrow('before_recovery_marker_write');

        $this->files->writeJson($this->root->recoveryMarkerPath($operationId), [
            'operation_id' => $operationId,
            'status' => self::STATUS_RECOVERY_REQUIRED,
            'context' => $context,
            'marked_at' => $this->now(),
            'cleared_at' => null,
        ], 0600);
    }

    /**
     * Clear a recovery marker once the operation has been reconciled.
     */
    public function clear(string $operationId): void
    {
        $path = $this->root->recoveryMarkerPath($operationId);
        $existing = $this->files->readJson($path);

        if ($existing === null) {
            return;
        }

        $existing['status'] = self::STATUS_RECOVERED;
        $existing['cleared_at'] = $this->now();

        $this->files->writeJson($path, $existing, 0600);
    }

    public function isRequired(string $operationId): bool
    {
        $marker = $this->status($operationId);

        return $marker !== null && ($marker['status'] ?? null) === self::STATUS_RECOVERY_REQUIRED;
    }

    /**
     * @return array<string, mixed>|null
     */
    public function status(string $operationId): ?array
    {
        return $this->files->readJson($this->root->recoveryMarkerPath($operationId));
    }

    private function now(): string
    {
        return now()->toIso8601String();
    }
}
