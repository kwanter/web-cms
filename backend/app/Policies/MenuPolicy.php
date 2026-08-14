<?php

namespace App\Policies;

use App\Models\Menu;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Menu management is admin_it-only (navigation structure affects the
 * entire site), matching routes/api.php.
 */
class MenuPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function view(User $user, Menu $menu): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function update(User $user, Menu $menu): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function delete(User $user, Menu $menu): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function deleteAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
