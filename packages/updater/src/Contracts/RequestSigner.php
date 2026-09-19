<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface RequestSigner
{
    public function keyId(): string;

    public function canonicalizeQuery(string $rawQuery): string;

    /** @return array<string, string> */
    public function headers(string $scheme, string $method, string $path, string $rawQuery, string $body, int $timestamp, string $secret): array;
}
