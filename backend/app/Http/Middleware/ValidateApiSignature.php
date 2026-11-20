<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Support\ApiSignature\ApiCredentials;
use App\Support\ApiSignature\CanonicalQuery;
use App\Support\ApiSignature\MalformedQueryException;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Date;
use Symfony\Component\HttpFoundation\Response;

class ValidateApiSignature
{
    /**
     * Legacy runtime absolute timestamp window (±300 seconds).
     */
    private const RUNTIME_MAX_AGE_SECONDS = 300;

    /**
     * build-v1 accepts timestamps from 120 seconds in the past through
     * 30 seconds in the future (application clock).
     */
    private const BUILD_PAST_SECONDS = 120;

    private const BUILD_FUTURE_SECONDS = 30;

    public const KEY_ID_BUILD_V1 = 'build-v1';

    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $keyIdHeader = $request->header('X-API-Key-Id');
        $keyId = is_string($keyIdHeader) ? trim($keyIdHeader) : '';

        // Unknown non-empty key IDs never fall back to legacy verification.
        if ($keyId !== '' && $keyId !== self::KEY_ID_BUILD_V1) {
            return $this->unauthorized('Unknown API key id');
        }

        $isBuild = $keyId === self::KEY_ID_BUILD_V1;

        // build-v1 is GET-only. Reject every non-GET before controller work,
        // even if the signature would otherwise validate.
        if ($isBuild && strtoupper($request->method()) !== 'GET') {
            return response()->json([
                'error' => 'Unauthorized',
                'message' => 'build-v1 accepts GET only',
            ], 401);
        }

        $runtimeSecret = config('app.api_shared_secret');
        $buildSecret = config('app.api_build_shared_secret');
        $signatureSkip = (bool) config('app.api_signature_skip', false);

        // Production always validates the complete credential pair before any
        // signed request is authenticated: both secrets exact 64-hex and distinct.
        // Never log the values.
        if (app()->environment('production')) {
            $pairErrors = ApiCredentials::validatePair($runtimeSecret, $buildSecret, true);
            if ($pairErrors !== []) {
                abort(500, 'API credentials are not valid for production.');
            }
        }

        $sharedSecret = $isBuild ? $buildSecret : $runtimeSecret;

        if (! is_string($sharedSecret) || $sharedSecret === '') {
            if (! $isBuild && $signatureSkip) {
                logger()->warning('ValidateApiSignature: API_SHARED_SECRET not set, skipping validation (API_SIGNATURE_SKIP=true).');

                return $next($request);
            }

            if ($isBuild) {
                abort(500, 'API_BUILD_SHARED_SECRET is not configured.');
            }

            abort(500, 'API_SHARED_SECRET is not configured. Set it, or set API_SIGNATURE_SKIP=true for local dev only.');
        }

        // build-v1 always requires exact 64-hex, even outside production.
        // Runtime short secrets remain allowed only for non-production fixtures.
        if ($isBuild && ! ApiCredentials::isValidHexSecret($sharedSecret)) {
            abort(500, 'API_BUILD_SHARED_SECRET is malformed.');
        }

        $timestampHeader = $request->header('X-API-Timestamp');
        $signatureHeader = $request->header('X-API-Signature');

        if (empty($timestampHeader) || empty($signatureHeader)) {
            return $this->unauthorized('Missing required signature headers');
        }

        // Accept only integer Unix-second timestamps. Reject decimals, exponents,
        // whitespace, and other numeric-like forms (is_numeric alone is too loose).
        if (preg_match('/^-?\d+$/', $timestampHeader) !== 1) {
            return $this->unauthorized('Invalid timestamp format');
        }

        $timestamp = (int) $timestampHeader;
        // Application clock — same source exposed as ISO server_time on health.
        $now = Date::now()->getTimestamp();

        if ($isBuild) {
            if ($timestamp < ($now - self::BUILD_PAST_SECONDS) || $timestamp > ($now + self::BUILD_FUTURE_SECONDS)) {
                return $this->unauthorized('Request timestamp expired');
            }
        } elseif (abs($now - $timestamp) > self::RUNTIME_MAX_AGE_SECONDS) {
            return $this->unauthorized('Request timestamp expired');
        }

        $method = strtoupper($request->method());
        $path = '/'.ltrim($request->path(), '/');
        $bodyContent = $request->getContent() ?: '';
        $bodyHash = hash('sha256', $bodyContent);

        if ($isBuild) {
            try {
                // Derive from the raw query string; the framework query bag may
                // collapse duplicates and is not the integrity authority.
                $rawQuery = $request->server->get('QUERY_STRING');
                $canonicalQuery = CanonicalQuery::canonicalize(
                    is_string($rawQuery) ? $rawQuery : '',
                );
            } catch (MalformedQueryException) {
                return $this->unauthorized('Malformed query string');
            }

            $stringToSign = implode('.', [
                (string) $timestamp,
                self::KEY_ID_BUILD_V1,
                $method,
                $path,
                $canonicalQuery,
                $bodyHash,
            ]);

            $expectedSignature = hash_hmac('sha256', $stringToSign, $sharedSecret);

            if (! hash_equals($expectedSignature, $signatureHeader)) {
                return $this->unauthorized('Invalid signature');
            }
        } else {
            // Legacy runtime: the historical string is timestamp.METHOD.path.bodyHash.
            // It does not bind the query, so a captured request can be replayed
            // against a different query string inside the freshness window. The
            // configured mode controls the rollout of the query-bound form.
            $mode = (string) config('app.legacy_signature_query_binding', 'dual');
            $canonicalQuery = '';

            if ($mode !== 'off') {
                try {
                    $rawQuery = $request->server->get('QUERY_STRING');
                    $canonicalQuery = CanonicalQuery::canonicalize(
                        is_string($rawQuery) ? $rawQuery : '',
                    );
                } catch (MalformedQueryException) {
                    return $this->unauthorized('Malformed query string');
                }
            }

            $unbound = implode('.', [(string) $timestamp, $method, $path, $bodyHash]);
            $bound = implode('.', [(string) $timestamp, $method, $path, $canonicalQuery, $bodyHash]);

            $candidates = match ($mode) {
                'on' => [$bound],
                'off' => [$unbound],
                'dual' => [$bound, $unbound],
                default => null,
            };

            if ($candidates === null) {
                abort(500, 'Invalid API_LEGACY_QUERY_BINDING value.');
            }

            $valid = false;
            foreach ($candidates as $material) {
                $expectedSignature = hash_hmac('sha256', $material, $sharedSecret);
                if (hash_equals($expectedSignature, $signatureHeader)) {
                    $valid = true;
                    break;
                }
            }

            if (! $valid) {
                return $this->unauthorized('Invalid signature');
            }
        }

        // Replay within the accepted window is explicitly allowed for GET-only
        // build-v1 and for the legacy runtime write risk profile. Future
        // non-idempotent build-key capability requires nonce storage + protocol bump.
        return $next($request);
    }

    private function unauthorized(string $message): Response
    {
        return response()->json([
            'error' => 'Unauthorized',
            'message' => $message,
        ], 401);
    }
}
