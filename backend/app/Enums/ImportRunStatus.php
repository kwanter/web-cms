<?php

declare(strict_types=1);

namespace App\Enums;

/**
 * Lifecycle of one row in `import_runs`.
 *
 * Same four states as an integration run: the importer records Running when it
 * starts, then success, partial (some items failed) or failed.
 */
enum ImportRunStatus: string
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
