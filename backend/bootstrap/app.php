<?php

use App\Http\Middleware\SetCacheHeaders;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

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
        $middleware->trustProxies(at: '*');
        $middleware->alias([
            'cache.headers' => SetCacheHeaders::class,
            'admin.role' => \App\Http\Middleware\RequireAdminRole::class,
            'api.signature' => \App\Http\Middleware\ValidateApiSignature::class,
        ]);
        $middleware->throttleApi();
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();
