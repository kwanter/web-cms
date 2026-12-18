<?php

namespace App\Providers;

use App\Http\Controllers\Api\V1\Admin\HomepageSlideController;
use App\Http\Requests\Api\V1\Admin\UpsertHomepageSlideRequest;
use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\Category;
use App\Models\Collection;
use App\Models\GalleryItem;
use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Models\Menu;
use App\Models\PersonnelProfile;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\RssItem;
use App\Models\Setting;
use App\Models\SippSchedule;
use App\Models\Survey;
use App\Models\Tag;
use App\Models\User;
use App\Models\YoutubeItem;
use App\Observers\AuditObserver;
use App\Observers\PostObserver;
use App\Observers\PostPdfReferenceObserver;
use App\Observers\PublicCacheObserver;
use App\Repositories\EloquentSystemUpdateRepository;
use App\Support\AdminRole;
use App\Support\AuditLogger;
use App\Support\AuthOriginConfig;
use App\Support\QueueFailureHeartbeat;
use App\Support\SippPushToken;
use App\Support\Updater\AppRequestSigner;
use App\Support\Updater\UserOperatorResolver;
use App\Support\UpdaterConfig;
use Dedoc\Scramble\Scramble;
use Dedoc\Scramble\Support\Generator\OpenApi;
use Dedoc\Scramble\Support\Generator\Operation;
use Dedoc\Scramble\Support\Generator\Schema;
use Dedoc\Scramble\Support\Generator\SecurityRequirement;
use Dedoc\Scramble\Support\Generator\SecurityScheme;
use Dedoc\Scramble\Support\Generator\Server;
use Dedoc\Scramble\Support\Generator\Types\ObjectType;
use Dedoc\Scramble\Support\RouteInfo;
use Illuminate\Auth\Events\Login;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Queue\Events\JobFailed;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;
use WebCms\Updater\Contracts\OperatorResolver;
use WebCms\Updater\Contracts\RequestSigner;
use WebCms\Updater\Contracts\SystemUpdateRepository;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(SystemUpdateRepository::class, EloquentSystemUpdateRepository::class);
        $this->app->bind(OperatorResolver::class, UserOperatorResolver::class);
        $this->app->bind(RequestSigner::class, AppRequestSigner::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->assertAuthOriginAlignment();
        $this->assertUpdaterConfigCoherent();

        Post::observe(PostObserver::class);
        Post::observe(PostPdfReferenceObserver::class);
        Application::observe(AuditObserver::class);
        Menu::observe(AuditObserver::class);
        PersonnelProfile::observe(AuditObserver::class);
        GalleryItem::observe(AuditObserver::class);
        HomepageSlide::observe(AuditObserver::class);
        CaseStatistic::observe(AuditObserver::class);
        Survey::observe(AuditObserver::class);
        User::observe(AuditObserver::class);
        Setting::observe(AuditObserver::class);

        // Models that change public content but have no audit trail still
        // invalidate public caches (6.3).
        foreach ([MediaFile::class, Collection::class, SippSchedule::class, RssItem::class, YoutubeItem::class, Category::class, Tag::class, PostMedia::class] as $model) {
            $model::observe(PublicCacheObserver::class);
        }

        // Ops heartbeat: a permanently failed queue job pings the ops channel
        // (QUEUE_FAIL_HEARTBEAT_URL). Fail-soft; no job payload leaves the host.
        Queue::failing(function (JobFailed $event): void {
            app(QueueFailureHeartbeat::class)->handle($event);
        });

        Event::listen(Login::class, function (Login $event): void {
            $user = $event->user;

            if (! $user instanceof User) {
                return;
            }

            $user->forceFill([
                'last_login_at' => now(),
            ])->saveQuietly();

            AuditLogger::log('login', 'auth', $user);
        });

        RateLimiter::for('api', function (object $request): Limit {
            if ($request instanceof Request
                && $request->is('api/v1/admin/media-files/uploads/*/chunks/*')
                && $request->user() !== null) {
                return Limit::perMinute(240)->by($request->user()->id.'|'.$request->ip());
            }

            return Limit::perMinute(60)->by($request->ip());
        });

        RateLimiter::for('public-read', function (Request $request): Limit {
            $maxAttempts = $this->app->environment('local') ? 600 : 300;

            return Limit::perMinute($maxAttempts)->by($request->ip());
        });

        RateLimiter::for('login', function (Request $request): Limit {
            return Limit::perMinute(5)->by($request->input('nip', 'unknown').'|'.$request->ip());
        });

        // AUD-38: hard IP cap on login attempts regardless of NIP, so a
        // credential-stuffing list of public NIPs cannot rotate past the
        // per-account limiter.
        RateLimiter::for('login-ip', function (Request $request): Limit {
            return Limit::perMinute(10)->by($request->ip());
        });

        // Declared abilities mirroring the admin.role route tiers — used by
        // Filament pages since route middleware cannot guard panel pages.
        Gate::define('manage-system', fn (?User $user): bool => AdminRole::isAdminIt($user));
        Gate::define('manage-content', fn (?User $user): bool => AdminRole::isContentRole($user));

        // The office-LAN push runner has no terminal to renew a credential on,
        // so its token opts out of the global `sanctum.expiration` window by
        // carrying a dedicated ability. Ordinary tokens keep expiring on
        // schedule; see SippPushToken.
        Sanctum::authenticateAccessTokensUsing(
            static fn (mixed $accessToken, bool $isValid): bool => $isValid || SippPushToken::outlivesExpiration($accessToken)
        );

        $this->documentHomepageSlideTransport();
    }

    private function documentHomepageSlideTransport(): void
    {
        Scramble::configure()
            ->resolveOperationMethodsUsing(function (Route $route): array|string {
                return $route->getActionName() === HomepageSlideController::class.'@update'
                    ? ['put', 'patch']
                    : strtolower($route->methods()[0]);
            })
            ->withDocumentTransformers(function (OpenApi $document): void {
                $document->components->addSecurityScheme('homepageSlideSession', SecurityScheme::apiKey('cookie', 'web-cms-admin-session')
                    ->setDescription('Sanctum CMS session. SESSION_COOKIE may override the deployment cookie name. Mutations also require X-CSRF-TOKEN from GET /api/v1/auth/csrf-token; all requests require the exact CMS Origin.'));

                $create = $document->components->hasSchema(UpsertHomepageSlideRequest::class)
                    ? $document->components->getSchema(UpsertHomepageSlideRequest::class)->type
                    : null;
                if ($create instanceof ObjectType) {
                    // One runtime FormRequest serves create and partial update;
                    // Scramble evaluates its reusable schema in create mode.
                    $update = $create->clone()->setRequired([]);
                    $reference = $document->components->addSchema('UpdateHomepageSlideRequest', Schema::fromType($update));
                    foreach ($document->paths as $path) {
                        foreach ($path->operations as $operation) {
                            if (in_array($operation->method, ['put', 'patch'], true)
                                && $path->path === 'admin/homepage-slides/{homepageSlide}') {
                                $operation->requestBodyObject?->setContent('application/json', $reference)->required(false);
                            }
                        }
                    }
                }
            })
            ->withOperationTransformers(function (Operation $operation, RouteInfo $route): void {
                if ($route->className() !== HomepageSlideController::class
                    || ! in_array($route->methodName(), ['index', 'store', 'show', 'update', 'destroy'], true)) {
                    return;
                }

                // Like scramble.servers, published documentation uses pinned
                // production origins rather than the export machine's APP_URL.
                $operation->servers([Server::make('https://admin-api.pn-tanahgrogot.go.id/api/v1')]);
                $operation->security = [new SecurityRequirement(['homepageSlideSession' => []])];
                if ($operation->method === 'get') {
                    $operation->addSecurity(new SecurityRequirement(['http' => []]));
                }
            });
    }

    /**
     * TICKET-03: fail loudly when the cross-origin auth config is misaligned in
     * production, instead of surfacing as silent 401/419 errors at runtime.
     *
     * Only enforced in production. Local and testing environments run with
     * looser config (and may not set CMS_FRONTEND_URL). Console is exempt so a
     * deploy-time `artisan config:cache` cannot be bricked by a not-yet-set env
     * value; the check still fires on the first web request.
     *
     * The `updater:doctor`-style CLI equivalent lives in the auth:doctor command
     * so operators can validate before deploying.
     */
    private function assertAuthOriginAlignment(): void
    {
        if (! $this->app->environment('production') || $this->app->runningInConsole()) {
            return;
        }

        $errors = AuthOriginConfig::validate(requireHttps: true);
        if ($errors !== []) {
            throw new \RuntimeException(
                'CMS auth-origin configuration is invalid. '
                .'See ops/ENVIRONMENT.md → Cross-origin auth alignment. Problems: '
                .implode(' | ', $errors),
            );
        }
    }

    /**
     * TICKET-12: fail loudly when the self-updater is enabled but misconfigured
     * (no working install path, or missing/invalid signing or nonce keys),
     * instead of letting an install attempt fail closed in production. Only
     * enforced in production and only when the updater is enabled; console is
     * exempt so a deploy-time artisan step is never bricked (the check still
     * fires on the first web request). Run `php artisan updater:doctor` to
     * validate ahead of a deploy.
     */
    private function assertUpdaterConfigCoherent(): void
    {
        if (! $this->app->environment('production') || $this->app->runningInConsole()) {
            return;
        }

        if (! UpdaterConfig::enabled()) {
            return;
        }

        $errors = UpdaterConfig::validate(isProduction: true);
        if ($errors !== []) {
            throw new \RuntimeException(
                'Self-updater is enabled but misconfigured (TICKET-12). '
                .'Run `php artisan updater:doctor` and see ADR-005. Problems: '
                .implode(' | ', $errors),
            );
        }
    }
}
