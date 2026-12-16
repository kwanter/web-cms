<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'frontend' => [
        'url' => env('FRONTEND_APP_URL', env('FRONTEND_URL', 'http://localhost:3000')),
        // POST target that clears the Next data cache and ISR route cache on a
        // content write. Empty secret = the call is skipped.
        'revalidate_url' => env('FRONTEND_REVALIDATE_URL'),
        'revalidate_secret' => env('FRONTEND_REVALIDATE_SECRET'),
    ],

    'rss' => [
        'dns_fallback' => [
            'rss.pt-yogyakarta.go.id' => env('RSS_DNS_FALLBACK_IPS', ''),
            'badilum.mahkamahagung.go.id' => env('RSS_BADILUM_DNS_FALLBACK_IPS', ''),
            'pt-samarinda.go.id' => env('RSS_PT_SAMARINDA_DNS_FALLBACK_IPS', ''),
        ],
    ],

    'cms_api_url' => env('CMS_API_URL'),

    // Edge copy of the public API. The origin sends s-maxage; Cloudflare holds
    // it until this purge runs on a content write. Credentials absent = no-op.
    'cloudflare' => [
        'enabled' => env('CLOUDFLARE_PURGE_ENABLED', true),
        'zone_id' => env('CLOUDFLARE_ZONE_ID'),
        'api_token' => env('CLOUDFLARE_API_TOKEN'),
    ],

    // Fossilized one-shot migration tooling (round-7): off by default in prod.
    // Enable only while a WordPress migration is actually running.
    'wordpress' => [
        'import_enabled' => env('WORDPRESS_IMPORT_ENABLED', false),
    ],

];
