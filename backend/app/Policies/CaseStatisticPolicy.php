<?php

namespace App\Policies;

use App\Models\CaseStatistic;
use App\Models\User;
use App\Support\AdminRole;

/**
 * Case statistics are admin_it-only: routes/api.php gates every
 * case-statistics route with admin.role:admin_it (sensitive judicial data).
 */
class CaseStatisticPolicy
{
    public function viewAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function view(User $user, CaseStatistic $caseStatistic): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function create(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function update(User $user, CaseStatistic $caseStatistic): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function delete(User $user, CaseStatistic $caseStatistic): bool
    {
        return AdminRole::isAdminIt($user);
    }

    public function deleteAny(User $user): bool
    {
        return AdminRole::isAdminIt($user);
    }
}
