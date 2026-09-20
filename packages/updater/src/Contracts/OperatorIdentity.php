<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface OperatorIdentity
{
    public function id(): int;

    public function isActive(): bool;

    public function isAdminIt(): bool;
}
