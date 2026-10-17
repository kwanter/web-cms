<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Collection;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Collections are readable by both admin tiers; mutations remain admin_it-only.
 */
class CollectionPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function view(User $user, Collection $collection): bool
    {
        return AdminRole::isContentRole($user);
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
