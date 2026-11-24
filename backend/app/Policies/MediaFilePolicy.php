<?php

namespace App\Policies;

use App\Models\MediaFile;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Mirrors routes/api.php: read/upload/restore open to both tiers;
 * delete paths admin_it-only; update and trash scoped to the uploader or admin_it.
 */
class MediaFilePolicy
{
    public function view(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function update(User $user, MediaFile $file): bool
    {
        return AdminRole::isAdminIt($user) || $file->uploaded_by === $user->id;
    }

    public function delete(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function trash(User $user, MediaFile $file): bool
    {
        return AdminRole::isAdminIt($user) || $file->uploaded_by === $user->id;
    }

    public function restore(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function forceDelete(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function bulkDelete(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
