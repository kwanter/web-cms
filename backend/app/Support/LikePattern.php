<?php

declare(strict_types=1);

namespace App\Support;

final class LikePattern
{
    public static function contains(string $value): string
    {
        return '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value).'%';
    }
}
