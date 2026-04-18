<?php

namespace App\Policies;

use App\Models\MediaFile;
use App\Models\User;

class MediaFilePolicy
{
    public function view(User $user): bool
    {
        return true;
    }

    public function create(User $user): bool
    {
        return true;
    }

    public function delete(User $user): bool
    {
        return $user->role === 'admin_it';
    }

    public function bulkDelete(User $user): bool
    {
        return $user->role === 'admin_it';
    }
}
