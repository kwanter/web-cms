<?php

declare(strict_types=1);

namespace App\Support\Updater;

use App\Http\Middleware\ValidateApiSignature;
use App\Support\ApiSignature\CanonicalQuery;
use App\Support\ApiSignature\MalformedQueryException;
use WebCms\Updater\Contracts\RequestSigner;
use WebCms\Updater\V2\ControlPlaneException;

/**
 * App-side RequestSigner port: byte-identical to the header-building that
 * formerly lived in BackendProbe::legacyHeaders()/buildHeaders().
 *
 * Schemes:
 *  - 'legacy'   -> timestamp.METHOD.path.sha256(body), X-API-Timestamp + signature only.
 *  - 'build-v1' -> timestamp.KEY_ID.METHOD.path.canonicalQuery.sha256(body),
 *                  plus X-API-Key-Id. Selects the build-v1 secret at the caller.
 */
final class AppRequestSigner implements RequestSigner
{
    // SCHEME_LEGACY is inherited from the RequestSigner contract; this class
    // must not redeclare scheme vocabulary.

    public function keyId(): string
    {
        return ValidateApiSignature::KEY_ID_BUILD_V1;
    }

    public function canonicalizeQuery(string $rawQuery): string
    {
        try {
            return CanonicalQuery::canonicalize($rawQuery);
        } catch (MalformedQueryException $exception) {
            throw new ControlPlaneException('Malformed query string for request signing.', 0, $exception);
        }
    }

    /**
     * @return array<string, string>
     */
    public function headers(string $scheme, string $method, string $path, string $rawQuery, string $body, int $timestamp, string $secret): array
    {
        $method = strtoupper($method);
        $bodyHash = hash('sha256', $body);

        if ($scheme === self::SCHEME_LEGACY) {
            // Query-bound like the backend's legacy mode. The deployed Node
            // runtime signs the same way; a probe aimed at a signed route must
            // keep working when API_LEGACY_QUERY_BINDING is flipped to `on`.
            $signature = hash_hmac('sha256', implode('.', [
                (string) $timestamp,
                $method,
                $path,
                $this->canonicalizeQuery($rawQuery),
                $bodyHash,
            ]), $secret);

            return [
                'X-API-Timestamp' => (string) $timestamp,
                'X-API-Signature' => $signature,
            ];
        }

        if ($scheme !== $this->keyId()) {
            throw new ControlPlaneException('Unsupported request signing scheme.');
        }

        $signature = hash_hmac('sha256', implode('.', [
            (string) $timestamp,
            $scheme,
            $method,
            $path,
            $this->canonicalizeQuery($rawQuery),
            $bodyHash,
        ]), $secret);

        return [
            'X-API-Key-Id' => $scheme,
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
        ];
    }
}
