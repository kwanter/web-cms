<?php

declare(strict_types=1);

namespace App\Support;

use App\Models\User;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * The office-LAN `sipp:push` runner authenticates from a machine the operator
 * cannot reach a terminal on, and nothing there can renew a credential on a
 * schedule. `sanctum.expiration` (SANCTUM_EXPIRATION, 14 days by default) would
 * kill that token on a fixed cycle, so a push token carries a dedicated ability
 * that opts it out of that window while every other token keeps the normal
 * schedule.
 *
 * The marker is deliberately not `*`: `can()` treats `*` as a wildcard, so a
 * membership test against the literal string is what separates these tokens
 * from ordinary ones.
 */
final class SippPushToken
{
    /** Opt-out marker carried only by the office-LAN push runner's token. */
    public const ABILITY = 'sipp:push:long-lived';

    /**
     * Abilities for a newly issued push token.
     *
     * @return list<string>
     */
    public static function abilities(): array
    {
        return [self::ABILITY];
    }

    /**
     * Whether a token that failed the global expiration window must still be
     * accepted. Everything else about the token — its explicit `expires_at`,
     * the item it belongs to, and that item's current role — is rechecked here,
     * so the opt-out can never outlive the account it was issued for.
     */
    public static function outlivesExpiration(?PersonalAccessToken $token): bool
    {
        if (! $token instanceof PersonalAccessToken) {
            return false;
        }

        if (! in_array(self::ABILITY, (array) $token->abilities, true)) {
            return false;
        }

        $explicitExpiry = $token->expires_at;

        if ($explicitExpiry !== null && $explicitExpiry->isPast()) {
            return false;
        }

        $tokenable = $token->tokenable;

        return $tokenable instanceof User
            && $tokenable->is_active
            && $tokenable->isAdminIt();
    }
}
