<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface OperatorResolver
{
    public function current(): ?OperatorIdentity;
}
