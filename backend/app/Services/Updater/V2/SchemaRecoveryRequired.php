<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

final class SchemaRecoveryRequired extends ControlPlaneException
{
    public function __construct(
        public readonly string $operationId,
        public readonly string $reason,
        public readonly int $targetBatch,
        ?\Throwable $previous = null,
    ) {
        parent::__construct(
            "Schema recovery required for operation {$operationId}: {$reason}.",
            0,
            $previous,
        );
    }
}
