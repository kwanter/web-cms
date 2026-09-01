<?php

namespace App\Policies;

use App\Models\Post;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Authorization rules for Post/Page records.
 *
 * Rules (matching the documented PostPolicy decision):
 *   - admin_it can create, update, and delete any post or page.
 *   - staff_humas can create posts/pages (panel access) but may only
 *     update or delete their OWN records (author_id === user->id).
 *
 * This keeps a staff editor from silently rewriting or removing another
 * admin's published content. Read access is handled by panel/middleware
 * scoping, not here, so viewAny/view intentionally return true for any
 * authenticated panel user. Minting a preview mints a bearer signed URL,
 * so it follows update ownership (panel read-scoping is unchanged).
 */
class PostPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function view(User $user, Post $post): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function update(User $user, Post $post): bool
    {
        if (AdminRole::isAdminIt($user)) {
            return true;
        }

        return $post->author_id === $user->id;
    }

    /**
     * Preview mints a 15-minute bearer signed URL, so it follows update
     * ownership — see the class docblock.
     */
    public function preview(User $user, Post $post): bool
    {
        return $this->update($user, $post);
    }

    public function delete(User $user, Post $post): bool
    {
        return $this->update($user, $post);
    }

    /**
     * Restore and force-delete are admin-only operations.
     */
    public function restore(User $user, Post $post): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function forceDelete(User $user, Post $post): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
