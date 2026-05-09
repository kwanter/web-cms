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
        $schedule->command('integrations:sync-sipp')->everyThirtyMinutes();
        $schedule->command('integrations:sync-youtube')->everySixHours();
        $schedule->command('database:backup')->dailyAt('01:30');
        $schedule->command('posts:cleanup-temp')->everyFiveMinutes();
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // H7: Restrict trusted proxies in production — replace at: '*' with specific IPs:
        //   trustProxies(ips: ['10.0.0.1', '10.0.0.2']) or use trustTrafficFrom() for known load balancers.
        //   Headers should still include X-FORWARDED-FOR and X-FORWARDED-HOST for HTTPS offloading.
        $middleware->trustProxies(
            at: '*',
            headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_HOST | Request::HEADER_X_FORWARDED_PORT,
        );
        $middleware->alias([
            'cache.headers' => SetCacheHeaders::class,
            'admin.role' => RequireAdminRole::class,
            'api.signature' => ValidateApiSignature::class,
        ]);
        $middleware->throttleApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
