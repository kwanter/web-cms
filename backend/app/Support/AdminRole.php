<?php

namespace App\Support;

use App\Models\User;

/**
 * Single authority mirroring the admin.role route-middleware tiers in
 * routes/api.php. Policies and Filament page gates must delegate here
 * instead of re-encoding role strings.
 */
final class AdminRole
{
    /** Both tiers: admin_it and staff_humas (content work). */
    public const CONTENT_ROLES = ['admin_it', 'staff_humas'];

    /**
     * Both tiers: admin_it and staff_humas (content work).
     *
     * The role column is a DB enum holding exactly these values today, so a
     * membership test on the annotated union is provably true. The guard
     * stays, and runs through a `string` parameter, so a third role added to
     * that enum is denied instead of silently granted content access.
     */
    public static function isContentRole(?User $user): bool
    {
        return $user !== null && self::roleIsContentTier($user->role);
    }

    private static function roleIsContentTier(string $role): bool
    {
        return in_array($role, self::CONTENT_ROLES, true);
    }

    /** admin_it only (system ops). */
    public static function isAdminIt(?User $user): bool
    {
        return $user !== null && $user->role === 'admin_it';
    }
}
