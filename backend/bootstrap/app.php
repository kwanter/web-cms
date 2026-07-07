<?php

use App\Http\Middleware\RequireAdminRole;
use App\Http\Middleware\SetCacheHeaders;
use App\Http\Middleware\ValidateApiSignature;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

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
        $trustedProxies = array_filter(array_map('trim', explode(',', (string) env('TRUSTED_PROXIES', ''))));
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
