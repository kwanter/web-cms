<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ValidateApiSignature
{
    /**
     * Maximum age of a request timestamp (in seconds).
     * Protects against replay attacks.
     */
    private const MAX_AGE_SECONDS = 300;

    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        // Shared secret must be configured — fail closed if missing or blank
        $sharedSecret = config('app.api_shared_secret');
        if (! is_string($sharedSecret) || strlen($sharedSecret) === 0) {
            if (app()->environment('production')) {
                abort(500, 'API_SHARED_SECRET is not configured');
            }

            // In non-production, log warning and skip validation
            logger()->warning('ValidateApiSignature: API_SHARED_SECRET not set, skipping validation');

            return $next($request);
        }

        // Extract required headers
        $timestampHeader = $request->header('X-API-Timestamp');
        $signatureHeader = $request->header('X-API-Signature');

        if (empty($timestampHeader) || empty($signatureHeader)) {
            return response()->json([
                'error' => 'Unauthorized',
                'message' => 'Missing required signature headers',
            ], 401);
        }

        // Validate timestamp format
        if (! is_numeric($timestampHeader)) {
            return response()->json([
                'error' => 'Unauthorized',
                'message' => 'Invalid timestamp format',
            ], 401);
        }

        $timestamp = (int) $timestampHeader;
        $now = time();

        // Check timestamp is within acceptable range
        if (abs($now - $timestamp) > self::MAX_AGE_SECONDS) {
            return response()->json([
                'error' => 'Unauthorized',
                'message' => 'Request timestamp expired',
            ], 401);
        }

        // Compute expected signature
        $method = strtoupper($request->method());
        $path = '/' . ltrim($request->path(), '/');
        $bodyContent = $request->getContent() ?: '';
        $bodyHash = hash('sha256', $bodyContent);

        $stringToSign = implode('.', [
            $timestamp,
            $method,
            $path,
            $bodyHash,
        ]);

        $expectedSignature = hash_hmac('sha256', $stringToSign, $sharedSecret);

        // Timing-safe comparison to prevent timing attacks
        if (! hash_equals($expectedSignature, $signatureHeader)) {
            return response()->json([
                'error' => 'Unauthorized',
                'message' => 'Invalid signature',
            ], 401);
        }

        return $next($request);
    }
}