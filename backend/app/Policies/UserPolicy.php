<?php

namespace App\Policies;

use App\Models\User;
use App\Support\AdminRole;

/**
 * User management is admin_it-only, matching routes/api.php.
 */
class UserPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function view(User $user, User $target): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function update(User $user, User $target): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function delete(User $user, User $target): bool
    {
        return AdminRole::isAdminIt($user) && $user->id !== $target->id;
    }

    public function deleteAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
