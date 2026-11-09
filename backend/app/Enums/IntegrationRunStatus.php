<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * Lifecycle of one row in `integration_runs`.
 *
 * A run starts Running and ends in exactly one terminal state. `partial` exists
 * for mixed outcomes (the SIPP rolling window); RSS and YouTube use success or
 * failed only.
 */
enum IntegrationRunStatus: string
{
    case Running = 'running';

    case Success = 'success';

    case Partial = 'partial';

    case Failed = 'failed';

    public function isTerminal(): bool
    {
        return $this !== self::Running;
    }
}
