<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Selects the explicit backend tree namespace for an updater operation.
 */
enum BackendOperationPurpose: string
{
    case Bootstrap = 'bootstrap';
    case CombinedCutover = 'combined-cutover';

    public function stagePrefix(): string
    {
        return match ($this) {
            self::Bootstrap => 'backend.bootstrap-stage.',
            self::CombinedCutover => 'backend.cutover-stage.',
        };
    }

    public function snapshotPrefix(): string
    {
        return match ($this) {
            self::Bootstrap => 'backend.pre-bootstrap.',
            self::CombinedCutover => 'backend.pre-cutover.',
        };
    }
}
