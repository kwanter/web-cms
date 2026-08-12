<?php

namespace App\Policies;

use App\Models\User;
use App\Models\User as UserModel;

/**
 * User management is admin_it-only. Staff cannot create, edit, or
 * delete admin accounts.
 */
class UserPolicy
{
    public function viewAny(UserModel $user): bool
    {
        return $user->isAdminIt();
    }

    public function view(UserModel $user, UserModel $target): bool
    {
        return $user->isAdminIt();
    }

    public function create(UserModel $user): bool
    {
        return $user->isAdminIt();
    }

    public function update(UserModel $user, UserModel $target): bool
    {
        return $user->isAdminIt();
    }

    public function delete(UserModel $user, UserModel $target): bool
    {
        return $user->isAdminIt() && $user->id !== $target->id;
    }

    public function deleteAny(UserModel $user): bool
    {
        return $user->isAdminIt();
    }
}
