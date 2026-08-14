<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Collection;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Collections are admin_it-only: routes/api.php gates every collections
 * route with admin.role:admin_it.
 */
class CollectionPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function view(User $user, Collection $collection): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function update(User $user, Collection $collection): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function delete(User $user, Collection $collection): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function addMedia(User $user, Collection $collection): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function removeMedia(User $user, Collection $collection): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
