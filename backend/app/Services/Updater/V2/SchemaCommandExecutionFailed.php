<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/** The live new-code artisan process could not be started or executed. */
final class SchemaCommandExecutionFailed extends ControlPlaneException
{
    public function __construct(
        public readonly string $command,
        ?\Throwable $previous = null,
    ) {
        parent::__construct("Schema lifecycle command could not execute: {$command}.", 0, $previous);
    }
}
