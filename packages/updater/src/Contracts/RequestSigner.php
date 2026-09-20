<?php

declare(strict_types=1);

namespace WebCms\Updater\Contracts;

interface RequestSigner
{
    /**
     * Scheme for the legacy signature: timestamp.METHOD.path.sha256(body).
     * No query string and no key id participate; the caller selects the
     * runtime secret. Any other scheme value must be the signer's keyId()
     * (build-v1: timestamp.KEY_ID.METHOD.path.canonicalQuery.sha256(body)).
     */
    public const SCHEME_LEGACY = 'legacy';

    public function keyId(): string;

    public function canonicalizeQuery(string $rawQuery): string;

    /** @return array<string, string> */
    public function headers(string $scheme, string $method, string $path, string $rawQuery, string $body, int $timestamp, string $secret): array;
}
