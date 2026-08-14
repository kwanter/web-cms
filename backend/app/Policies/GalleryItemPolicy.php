<?php

declare(strict_types=1);

namespace App\Policies;

use App\Models\GalleryItem;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Mirrors routes/api.php: gallery CRUD is open to both admin tiers, while
 * destructive paths (destroy, empty-trash) are admin_it-only.
 */
class GalleryItemPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function view(User $user, GalleryItem $galleryItem): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function update(User $user, GalleryItem $galleryItem): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function delete(User $user, GalleryItem $galleryItem): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function trash(User $user, GalleryItem $galleryItem): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function forceDelete(User $user, GalleryItem $galleryItem): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function restore(User $user, GalleryItem $galleryItem): bool
    {
        // Mirrors the restore route tier (admin.role:admin_it,admin_staff) —
        // restoring trashed content is a non-destructive content op, so both
        // admin tiers may do it. Trash/force-delete stay admin_it-only.
        return AdminRole::isContentRole($user);
    }

    public function emptyTrash(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
