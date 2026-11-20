<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Application Name
    |--------------------------------------------------------------------------
    |
    | This value is the name of your application, which will be used when the
    | framework needs to place the application's name in a notification or
    | other UI elements where an application name needs to be displayed.
    |
    */

    'name' => env('APP_NAME', 'Laravel'),

    /*
    |--------------------------------------------------------------------------
    | Application Environment
    |--------------------------------------------------------------------------
    |
    | This value determines the "environment" your application is currently
    | running in. This may determine how you prefer to configure various
    | services the application utilizes. Set this in your ".env" file.
    |
    */

    'env' => env('APP_ENV', 'production'),

    /*
    |--------------------------------------------------------------------------
    | Application Debug Mode
    |--------------------------------------------------------------------------
    |
    | When your application is in debug mode, detailed error messages with
    | stack traces will be shown on every error that occurs within your
    | application. If disabled, a simple generic error page is shown.
    |
    */

    'debug' => (bool) env('APP_DEBUG', false),

    /*
    |--------------------------------------------------------------------------
    | Application URL
    |--------------------------------------------------------------------------
    |
    | This URL is used by the console to properly generate URLs when using
    | the Artisan command line tool. You should set this to the root of
    | the application so that it's available within Artisan commands.
    |
    */

    'url' => env('APP_URL', 'http://localhost'),

    'frontend_url' => env('FRONTEND_URL', 'http://localhost:3000'),

    /*
    |--------------------------------------------------------------------------
    | Application Timezone
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default timezone for your application, which
    | will be used by the PHP date and date-time functions. The timezone
    | is set to "UTC" by default as it is suitable for most use cases.
    |
    */

    // WITA (Asia/Makassar, UTC+8). Tanah Grogot is in East Kalimantan.
    // Scheduled publishes, backups, and visitor rollups run in local time.
    // Note: Eloquent writes the app-local wall-clock value into timestamp
    // columns (not UTC) — DB and app timezone are coupled. Asia/Makassar
    // is DST-free so the +08:00 offset is stable year-round.
    'timezone' => 'Asia/Makassar',

    /*
    |--------------------------------------------------------------------------
    | Application Locale Configuration
    |--------------------------------------------------------------------------
    |
    | The application locale determines the default locale that will be used
    | by Laravel's translation / localization methods. This option can be
    | set to any locale for which you plan to have translation strings.
    |
    */

    'locale' => env('APP_LOCALE', 'en'),

    'fallback_locale' => env('APP_FALLBACK_LOCALE', 'en'),

    'faker_locale' => env('APP_FAKER_LOCALE', 'en_US'),

    /*
    |--------------------------------------------------------------------------
    | Encryption Key
    |--------------------------------------------------------------------------
    |
    | This key is utilized by Laravel's encryption services and should be set
    | to a random, 32 character string to ensure that all encrypted values
    | are secure. You should do this prior to deploying the application.
    |
    */

    'cipher' => 'AES-256-CBC',

    'key' => env('APP_KEY'),

    'previous_keys' => [
        ...array_filter(
            explode(',', (string) env('APP_PREVIOUS_KEYS', ''))
        ),
    ],

    /*
    |--------------------------------------------------------------------------
    | Maintenance Mode Driver
    |--------------------------------------------------------------------------
    |
    | These configuration options determine the driver used to determine and
    | manage Laravel's "maintenance mode" status. The "cache" driver will
    | allow maintenance mode to be controlled across multiple machines.
    |
    | Supported drivers: "file", "cache"
    |
    */

    'maintenance' => [
        'driver' => env('APP_MAINTENANCE_DRIVER', 'file'),
        'store' => env('APP_MAINTENANCE_STORE', 'database'),
    ],

    /*
    |--------------------------------------------------------------------------
    | API Shared Secret
    |--------------------------------------------------------------------------
    |
    | Shared secret for server-to-server HMAC authentication between
    | the Next.js frontend and Laravel backend public API.
    |
    */

    'api_shared_secret' => env('API_SHARED_SECRET'),

    // Distinct GET-only release-build credential. Must differ from the runtime
    // secret and is never used by the deployed Node runtime.
    'api_build_shared_secret' => env('API_BUILD_SHARED_SECRET'),

    // Explicit opt-in to skip request-signature validation when
    // API_SHARED_SECRET is not configured. Intended for local dev only.
    // Defaults to false so non-production environments that are publicly
    // reachable still get request-integrity protection.
    'api_signature_skip' => env('API_SIGNATURE_SKIP', false),

    // How the legacy runtime credential treats the query string.
    // off: historical unbound string (timestamp.METHOD.path.bodyHash).
    // dual: accept the query-bound string first, then the unbound one, so the
    //       backend and the Node runtime can roll out separately.
    // on: bound only. Flip after the Node runtime signs the canonical query.
    'legacy_signature_query_binding' => env('API_LEGACY_QUERY_BINDING', 'dual'),

    /*
    |--------------------------------------------------------------------------
    | Outbound Private-Host Allowlist
    |--------------------------------------------------------------------------
    |
    | Comma-separated exact hostnames that SafeOutboundUrl may resolve to a
    | private (RFC1918/ULA) address. Off by default — an empty list keeps the
    | strict SSRF policy in force everywhere. Only the listed hosts are
    | exempt, and only from the private-range check: reserved space (loopback,
    | link-local), the DNS pin and the redirect ban still apply.
    |
    | Needed on the office-LAN SIPP push runner, where the SIPP hostname
    | resolves to its LAN address instead of the public one.
    |
    */

    'outbound_allowed_private_hosts' => array_values(array_filter(
        array_map('trim', explode(',', (string) env('OUTBOUND_ALLOWED_PRIVATE_HOSTS', ''))),
        static fn (string $host): bool => $host !== '',
    )),

    // Server-side salt for visitor analytics pseudonymization (audit F8).
    // Used to derive a keyed HMAC over the visitor IP for the ip_address
    // column and over IP+UA for session_hash, so neither raw IPs nor plain
    // SHA-256 hashes (dictionary targets) are stored. Defaults to APP_KEY so
    // no additional secret must be provisioned, but operators may set a
    // dedicated VISITOR_PSEUDONYM_SALT to rotate independently of APP_KEY.
    'visitor_pseudonym_salt' => env('VISITOR_PSEUDONYM_SALT', env('APP_KEY')),

];
