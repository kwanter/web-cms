<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Lifecycle state of an operation's deployment token.
 */
enum TokenState: string
{
    case Seeded = 'seeded';
    case Claimed = 'claimed';
    case Consumed = 'consumed';
    case Invalidated = 'invalidated';
}
