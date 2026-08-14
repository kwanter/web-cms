<?php

namespace App\Policies;

use App\Models\Application;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Applications are admin_it-only: routes/api.php gates every applications
 * route with admin.role:admin_it.
 */
class ApplicationPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function view(User $user, Application $application): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function update(User $user, Application $application): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function delete(User $user, Application $application): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function deleteAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
