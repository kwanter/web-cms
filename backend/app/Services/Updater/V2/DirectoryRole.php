<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Role of a tree that carries an immutable directory identity marker.
 */
enum DirectoryRole: string
{
    case Live = 'live';
    case Stage = 'stage';
    case Snapshot = 'snapshot';
    case Quarantine = 'quarantine';
    case Rollback = 'rollback';
}
