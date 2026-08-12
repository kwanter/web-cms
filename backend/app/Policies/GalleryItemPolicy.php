<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\GalleryItem;
use App\Models\User;

class GalleryItemPolicy
{
    /**
     * Determine whether the user can view any gallery items.
     */
    public function viewAny(User $user): bool
    {
        return true;
    }

    /**
     * Determine whether the user can view a specific gallery item.
     */
    public function view(User $user, GalleryItem $galleryItem): bool
    {
        return true;
    }

    /**
     * Determine whether the user can create gallery items.
     */
    public function create(User $user): bool
    {
        return true;
    }

    /**
     * Determine whether the user can update a gallery item.
     */
    public function update(User $user, GalleryItem $galleryItem): bool
    {
        return true;
    }

    /**
     * Determine whether the user can delete (soft-delete) a gallery item.
     */
    public function delete(User $user, GalleryItem $galleryItem): bool
    {
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can move a gallery item to trash (soft-delete).
     */
    public function trash(User $user, GalleryItem $galleryItem): bool
    {
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can force-delete (permanently delete) a gallery item.
     */
    public function forceDelete(User $user, GalleryItem $galleryItem): bool
    {
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can restore a trashed gallery item.
     */
    public function restore(User $user, GalleryItem $galleryItem): bool
    {
        return $user->role === 'admin_it';
    }

    /**
     * Determine whether the user can empty the trash (batch force-delete all trashed items).
     */
    public function emptyTrash(User $user): bool
    {
        return $user->role === 'admin_it';
    }
}
