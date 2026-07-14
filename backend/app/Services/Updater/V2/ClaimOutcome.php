<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * Outcome of an attempted token claim.
 */
enum ClaimOutcome: string
{
    /** First claimant; the submitted token matched the expected digest. */
    case Won = 'won';

    /** Another request already claimed this operation's token. */
    case AlreadyClaimed = 'already_claimed';

    /** The operation has no armed expected token to claim against. */
    case NotSeeded = 'not_seeded';

    /** The submitted token did not match the expected digest (constant-time). */
    case Mismatch = 'mismatch';
}
