<?php

namespace App\Support;

use App\Models\User;

class AdminAccess
{
    public static function user(): ?User
    {
        $user = auth()->user();

        return $user instanceof User ? $user : null;
    }

    public static function canManageContent(): bool
    {
        return in_array(static::user()?->role, ['admin_it', 'staff_humas'], true);
    }

    public static function canManageSystem(): bool
    {
        return static::user()?->isAdminIt() ?? false;
    }

    public static function canViewAudit(): bool
    {
        return static::canManageContent();
    }
}
