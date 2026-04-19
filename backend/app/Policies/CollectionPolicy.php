<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\Collection;
use App\Models\User;

class CollectionPolicy
{
    /**
     * Determine whether the user can view any collections.
     */
    public function viewAny(User $user): bool
    {
        // Both admin_it and staff_humas can view collections
        return true;
    }

    /**
     * Determine whether the user can view a specific collection.
     */
    public function view(User $user, Collection $collection): bool
    {
        // Both admin_it and staff_humas can view specific collections
        return true;
    }

    /**
     * Determine whether the user can create collections.
     */
    public function create(User $user): bool
    {
        // Only admin_it can create collections
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can update a collection.
     */
    public function update(User $user, Collection $collection): bool
    {
        // Only admin_it can update collections
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can delete a collection.
     */
    public function delete(User $user, Collection $collection): bool
    {
        // Only admin_it can delete collections
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can add media to a collection.
     */
    public function addMedia(User $user, Collection $collection): bool
    {
        // Both admin_it and staff_humas can add media to collections
        return true;
    }

    /**
     * Determine whether the user can remove media from a collection.
     */
    public function removeMedia(User $user, Collection $collection): bool
    {
        // Both admin_it and staff_humas can remove media from collections
        return true;
    }
}
