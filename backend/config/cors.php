<?php

$frontendUrl = env('FRONTEND_URL');
$frontendUrl = is_string($frontendUrl) && trim($frontendUrl) !== '' ? trim($frontendUrl) : null;

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    // TICKET-03: the frontend origin lives here so the env() read happens once,
    // during config resolution (cache-safe). Runtime consumers — the CORS
    // allowlist below, App\Support\AuthOriginConfig, the boot check, and
    // `auth:doctor` — read config('cors.frontend_url'), never env(), so they
    // keep working after `php artisan config:cache`.
    'frontend_url' => $frontendUrl,

    // No hardcoded environment-specific default. The allowed origin is
    // FRONTEND_URL only; when unset the allowlist is empty (fail closed — deny
    // cross-origin credentialed requests) rather than silently allowing some
    // other environment's origin. AppServiceProvider::boot() asserts
    // FRONTEND_URL is set and stateful-aligned in production.
    'allowed_origins' => $frontendUrl === null ? [] : [$frontendUrl],
    'allowed_origins_patterns' => [],
    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-API-Key-Id',
        'X-API-Signature',
        'X-API-Timestamp',
        'X-Requested-With',
        'X-XSRF-TOKEN',
    ],
    'exposed_headers' => [],
    'max_age' => 600,
    'supports_credentials' => true,
];
