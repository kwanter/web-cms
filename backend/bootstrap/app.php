<?php

use App\Http\Middleware\EnsureApiHost;
use App\Http\Middleware\EnsureWordPressImportEnabled;
use App\Http\Middleware\RejectPersonalAccessTokens;
use App\Http\Middleware\RequireAdminRole;
use App\Http\Middleware\RequireCmsOrigin;
use App\Http\Middleware\RequireSippPushAbility;
use App\Http\Middleware\RequireStaffAdminArea;
use App\Http\Middleware\SetCacheHeaders;
use App\Http\Middleware\StripServerHeaders;
use App\Http\Middleware\ValidateApiSignature;
use App\Support\AuthOriginConfig;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Session\Middleware\StartSession;
use Illuminate\Support\Env;
use Illuminate\Support\Facades\Artisan;
use Laravel\Sanctum\Http\Middleware\AuthenticateSession;
use Sentry\Laravel\Integration;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withSchedule(function (Schedule $schedule): void {
        // cPanel shared hosting disables proc_open, which Laravel's scheduler
        // uses (Process::fromShellCommandline) to spawn command subprocesses.
        // On such hosts, Schedule::call() runs Artisan::call() in-process —
        // no subprocess needed.
        $canExec = function_exists('proc_open');

        $register = function (string $command) use ($schedule, $canExec) {
            return $canExec
                ? $schedule->command($command)
                : $schedule->call(fn () => Artisan::call($command))->name($command);
        };

        $register('visitors:rollup')->hourly();
        $register('posts:publish-scheduled')->everyMinute()->withoutOverlapping();
        $register('visitors:purge')->dailyAt('03:00');
        $register('media:purge-expired-trash')->dailyAt('02:00');
        $register('ops:prune-audit-logs')->weeklyOn(6, '02:00');
        $register('integrations:sync-rss')->hourly()->withoutOverlapping(60);
        $register('integrations:sync-sipp')->everyThirtyMinutes()->withoutOverlapping(60);
        $register('integrations:sync-youtube')->everySixHours()->withoutOverlapping(60);
        // Statistik perkara was manual-only and drifted months behind SIPP;
        // --auto syncs the current month nightly and advances the public
        // display period (active_case_period) forward, never backward.
        $register('sync:sipp-statistics --auto')->dailyAt('02:30')->withoutOverlapping(60);

        // Registered unconditionally: on proc_open-disabled hosts the
        // in-process fallback still runs it. MySQL dumps shell out to
        // mysqldump via Symfony Process and will fail there without
        // proc_open — the failure is recorded in last-run.json so the
        // health widget surfaces it instead of the cron silently dying.
        $register('database:backup')->dailyAt('01:30');

        $register('posts:cleanup-temp')->everyFiveMinutes();
        $register('media:cleanup-chunked-uploads')->hourly();
        $register('updater:auto-check')->everySixHours()->when(fn () => (bool) config('updater.enabled'));
    })
    ->withMiddleware(function (Middleware $middleware): void {
        // Enforce backend-host and browser-Origin policy before session and
        // CSRF middleware, including Sanctum's vendor-registered CSRF route.
        $middleware->web(
            prepend: [EnsureApiHost::class, RequireCmsOrigin::class],
            append: [AuthenticateSession::class],
        );
        $middleware->prependToPriorityList(
            before: StartSession::class,
            prepend: EnsureApiHost::class,
        );
        $middleware->prependToPriorityList(
            before: StartSession::class,
            prepend: RequireCmsOrigin::class,
        );

        $middleware->append(StripServerHeaders::class);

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
            // The reverse proxy must preserve the original Host. Never let a
            // forwarded-host value choose the API security surface.
            headers: Request::HEADER_X_FORWARDED_FOR | Request::HEADER_X_FORWARDED_PORT,
        );
        $middleware->alias([
            'cache.headers' => SetCacheHeaders::class,
            'admin.role' => RequireAdminRole::class,
            'admin.staff-area' => RequireStaffAdminArea::class,
            'api.signature' => ValidateApiSignature::class,
            'session.only' => RejectPersonalAccessTokens::class,
            'sipp.push.ability' => RequireSippPushAbility::class,
            'wordpress-import.enabled' => EnsureWordPressImportEnabled::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Compiled routes reject dot segments before PdfDeliveryController can return its private 400.
        $exceptions->render(function (MethodNotAllowedHttpException $e, Request $request) {
            if (! in_array($request->method(), ['GET', 'HEAD'], true)
                || ! $request->is('storage/*')
                || $request->getHost() !== AuthOriginConfig::publicApiHost()
                || array_intersect(['.', '..'], $request->segments()) === []) {
                return null;
            }

            return response('', 400, [
                'Cache-Control' => 'private, no-store',
                'X-Content-Type-Options' => 'nosniff',
            ]);
        });

        // Sentry captures exceptions when DSN is configured.
        // No-op when package not installed or DSN empty.
        $exceptions->reportable(function (Throwable $e): void {
            if (class_exists(Integration::class) && config('sentry.dsn')) {
                \Sentry\captureException($e);
            }
        })->stop(false);
    })->create();
