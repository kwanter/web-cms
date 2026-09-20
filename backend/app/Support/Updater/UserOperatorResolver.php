<?php

declare(strict_types=1);

namespace App\Support\Updater;

use App\Models\User;
use WebCms\Updater\Contracts\OperatorIdentity;
use WebCms\Updater\Contracts\OperatorResolver;

/**
 * Resolves the currently authenticated app User as an updater OperatorIdentity.
 *
 * The identity adapter lives in this file next to its resolver: it is only ever
 * constructed by the resolver, so no other caller needs to autoload it.
 */
final class UserOperatorResolver implements OperatorResolver
{
    public function current(): ?OperatorIdentity
    {
        $user = auth()->user();

        return $user instanceof User ? new UserOperatorIdentity($user) : null;
    }
}

final class UserOperatorIdentity implements OperatorIdentity
{
    public function __construct(private readonly User $user) {}

    public function id(): int
    {
        return $this->user->getUserId();
    }

    public function isActive(): bool
    {
        return (bool) $this->user->is_active;
    }

    public function isAdminIt(): bool
    {
        return $this->user->isAdminIt();
    }
}
