<?php

namespace Tests\Concerns;

use App\Http\Middleware\ValidateApiSignature;
use App\Support\ApiSignature\CanonicalQuery;
use Illuminate\Support\Facades\Date;

trait SignsApiRequests
{
    protected function signedGetJson(string $uri, array $headers = [], ?string $binding = null)
    {
        $timestamp = Date::now()->getTimestamp();
        $method = 'GET';
        $parts = parse_url($uri);
        $path = '/'.ltrim($parts['path'] ?? $uri, '/');
        $rawQuery = $parts['query'] ?? '';
        $bodyHash = hash('sha256', '');
        $binding ??= (string) config('app.legacy_signature_query_binding', 'dual');

        $material = $binding === 'off'
            ? [$timestamp, $method, $path, $bodyHash]
            : [$timestamp, $method, $path, CanonicalQuery::canonicalize($rawQuery), $bodyHash];

        $stringToSign = implode('.', $material);
        $secret = config('app.api_shared_secret', 'testapikey');
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->get($uri, array_merge($headers, [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ]));
    }

    protected function signedPostJson(string $uri, array $data = [], array $headers = [], ?string $binding = null)
    {
        $timestamp = Date::now()->getTimestamp();
        $method = 'POST';
        $parts = parse_url($uri);
        $path = '/'.ltrim($parts['path'] ?? $uri, '/');
        $rawQuery = $parts['query'] ?? '';
        $bodyContent = json_encode($data);
        $bodyHash = hash('sha256', $bodyContent);
        $binding ??= (string) config('app.legacy_signature_query_binding', 'dual');

        $material = $binding === 'off'
            ? [$timestamp, $method, $path, $bodyHash]
            : [$timestamp, $method, $path, CanonicalQuery::canonicalize($rawQuery), $bodyHash];

        $stringToSign = implode('.', $material);
        $secret = config('app.api_shared_secret', 'testapikey');
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->postJson($uri, $data, array_merge($headers, [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
        ]));
    }

    /**
     * Sign a build-v1 GET request. Query is integrity-bound via CanonicalQuery.
     */
    protected function buildV1GetJson(string $uri, array $headers = [], ?int $timestamp = null)
    {
        $timestamp ??= time();
        $method = 'GET';
        $parts = parse_url($uri);
        $path = '/'.ltrim($parts['path'] ?? $uri, '/');
        $rawQuery = $parts['query'] ?? '';
        $canonicalQuery = CanonicalQuery::canonicalize($rawQuery);
        $bodyHash = hash('sha256', '');

        $stringToSign = implode('.', [
            (string) $timestamp,
            ValidateApiSignature::KEY_ID_BUILD_V1,
            $method,
            $path,
            $canonicalQuery,
            $bodyHash,
        ]);
        $secret = config('app.api_build_shared_secret');
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->get($uri, array_merge($headers, [
            'X-API-Key-Id' => ValidateApiSignature::KEY_ID_BUILD_V1,
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ]));
    }
}
