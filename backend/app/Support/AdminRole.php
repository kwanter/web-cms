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
    public static function isContentRole(?User $user): bool
    {
        return $user !== null && in_array($user->role, ['admin_it', 'staff_humas'], true);
    }

    /** admin_it only (system ops). */
    public static function isAdminIt(?User $user): bool
    {
        return $user !== null && $user->role === 'admin_it';
    }
}
