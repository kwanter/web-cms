<?php

namespace App\Policies;

use App\Models\Application;
use App\Models\User;

/**
 * Application records: both admin_it and staff_humas can manage
 * (content-level resource). Matches AdminAccess::canManageContent().
 */
class ApplicationPolicy
{
    public function viewAny(User $user): bool
    {
        return $this->canManageContent($user);
    }

    public function view(User $user, Application $application): bool
    {
        return $this->canManageContent($user);
    }

    public function create(User $user): bool
    {
        return $this->canManageContent($user);
    }

    public function update(User $user, Application $application): bool
    {
        return $this->canManageContent($user);
    }

    public function delete(User $user, Application $application): bool
    {
        return $this->canManageContent($user);
    }

    public function deleteAny(User $user): bool
    {
        return $this->canManageContent($user);
    }

    private function canManageContent(User $user): bool
    {
        return in_array($user->role, ['admin_it', 'staff_humas'], true);
    }
}
