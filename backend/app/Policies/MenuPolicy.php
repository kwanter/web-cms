<?php

namespace App\Policies;

use App\Models\Menu;
use App\Models\User;

/**
 * Menu management is admin_it-only (navigation structure affects the
 * entire site). Matches the prior AdminAccess::canManageSystem() gate.
 */
class MenuPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isAdminIt();
    }

    public function view(User $user, Menu $menu): bool
    {
        return $user->isAdminIt();
    }

    public function create(User $user): bool
    {
        return $user->isAdminIt();
    }

    public function update(User $user, Menu $menu): bool
    {
        return $user->isAdminIt();
    }

    public function delete(User $user, Menu $menu): bool
    {
        return $user->isAdminIt();
    }

    public function deleteAny(User $user): bool
    {
        return $user->isAdminIt();
    }
}
