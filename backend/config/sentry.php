<?php

use Illuminate\Auth\AuthenticationException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

/**
 * Sentry configuration.
 *
 * The SDK is a no-op when SENTRY_LARAVEL_DSN is empty — safe for local dev
 * and CI without a Sentry account.
 *
 * @see https://docs.sentry.io/platforms/php/guides/laravel/
 */
$release = env('APP_VERSION');

if (! $release) {
    $versionFile = base_path('../VERSION');
    if (file_exists($versionFile)) {
        $release = trim((string) file_get_contents($versionFile)) ?: null;
    }
}

return [
    'dsn' => env('SENTRY_LARAVEL_DSN'),

    // Release tag for source map correlation. Falls back to VERSION file.
    'release' => $release ?: 'unknown',

    // 1.0 = capture all errors; lower to sample.
    'sample_rate' => env('SENTRY_ERROR_SAMPLE_RATE', 1.0),

    // Performance traces — 0.1 = 10% of transactions.
    'traces_sample_rate' => env('SENTRY_TRACES_SAMPLE_RATE', 0.1),

    // Capture SQL bindings in breadcrumbs (fine for internal court CMS).
    'send_default_pii' => false,

    // Ignore noisy exception types.
    'excluded_exceptions' => [
        ThrottleRequestsException::class,
        AuthenticationException::class,
        ValidationException::class,
        HttpResponseException::class,
        NotFoundHttpException::class,
    ],
];
