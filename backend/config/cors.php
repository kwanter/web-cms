<?php

$frontendUrl = env('FRONTEND_URL');
$frontendUrl = is_string($frontendUrl) && trim($frontendUrl) !== '' ? trim($frontendUrl) : null;
$cmsFrontendUrl = env('CMS_FRONTEND_URL');
$cmsFrontendUrl = is_string($cmsFrontendUrl) && trim($cmsFrontendUrl) !== ''
    ? rtrim(trim($cmsFrontendUrl), '/')
    : null;

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie'],
    'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

    // Resolve both origins during config loading so runtime auth validation
    // remains config-cache-safe. FRONTEND_URL is public identity; the CMS
    // frontend alone is allowed to make credentialed browser requests.
    'frontend_url' => $frontendUrl,
    'cms_frontend_url' => $cmsFrontendUrl,

    // No hardcoded environment-specific default. The allowed origin is
    // CMS_FRONTEND_URL only; when unset the allowlist is empty (fail closed).
    // Never add the public frontend origin to credentialed admin CORS.
    'allowed_origins' => $cmsFrontendUrl === null ? [] : [$cmsFrontendUrl],
    'allowed_origins_patterns' => [],
    'allowed_headers' => [
        'Accept',
        'Authorization',
        'Content-Type',
        'Origin',
        'X-API-Key-Id',
        'X-API-Signature',
        'X-API-Timestamp',
        'X-CSRF-TOKEN',
        'X-Requested-With',
        'X-XSRF-TOKEN',
    ],
    'exposed_headers' => [],
    'max_age' => 600,
    'supports_credentials' => true,
];
