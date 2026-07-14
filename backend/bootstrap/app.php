<?php

use App\Http\Middleware\RequireAdminRole;
use App\Http\Middleware\SetCacheHeaders;
use App\Http\Middleware\ValidateApiSignature;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Support\Env;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withSchedule(function (Schedule $schedule): void {
        $schedule->command('visitors:rollup')->hourly();
        $schedule->command('posts:publish-scheduled')->everyMinute();
        $schedule->command('visitors:purge')->dailyAt('03:00');
        $schedule->command('integrations:sync-rss')->hourly();
        $schedule->command('integrations:sync-sipp')->everyThirtyMinutes()->withoutOverlapping(60);
        $schedule->command('integrations:sync-youtube')->everySixHours();
        $schedule->command('database:backup')->dailyAt('01:30');
        $schedule->command('posts:cleanup-temp')->everyFiveMinutes();
        $schedule->command('updater:auto-check')->everySixHours()->when(fn () => (bool) config('updater.enabled'));
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // A1: Exempt /admin and /admin/* from PreventRequestsDuringMaintenance
        // so the operator can reach the Filament cutover UI and POST
        // /admin/cutover/resume while the public site is in artisan down
        // maintenance. The bare 'admin' entry covers the panel redirect at
        // /admin — Str::is('admin/*', 'admin') is false, so without it the
        // natural panel entry returns 503 during maintenance. Filament auth,
        // CSRF, session, and CutoverNonceProvenance remain enforced.
        $middleware->preventRequestsDuringMaintenance(except: ['admin', 'admin/*']);

        $trustedProxies = array_filter(array_map('trim', explode(',', (string) Env::get('TRUSTED_PROXIES', ''))));
        $middleware->trustProxies(
            at: $trustedProxies === [] ? null : $trustedProxies,
            headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PORT,
        );
        $middleware->alias([
            'cache.headers' => SetCacheHeaders::class,
            'admin.role' => RequireAdminRole::class,
            'api.signature' => ValidateApiSignature::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
