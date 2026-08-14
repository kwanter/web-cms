<?php

namespace App\Policies;

use App\Models\Survey;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Surveys: both admin tiers manage (routes/api.php has no extra
 * role middleware on surveys CRUD).
 */
class SurveyPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function view(User $user, Survey $survey): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function update(User $user, Survey $survey): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function delete(User $user, Survey $survey): bool
    {
        return AdminRole::isContentRole($user);
    }

    public function deleteAny(User $user): bool
    {
        return AdminRole::isContentRole($user);
    }
}
