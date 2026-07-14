<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * The only mutation actions authorized after a successful first rename.
 *
 * Generic mutation remains forbidden; the holder may only finish the paired
 * rename or compensate while still holding the external flock.
 */
enum PostRenameAction: string
{
    case Finish = 'finish';
    case Compensate = 'compensate';
}
