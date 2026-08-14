<?php

namespace App\Providers;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\Category;
use App\Models\Collection;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Menu;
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
use App\Observers\PublicCacheObserver;
use App\Policies\ApplicationPolicy;
use App\Policies\CaseStatisticPolicy;
use App\Policies\CollectionPolicy;
use App\Policies\GalleryItemPolicy;
use App\Policies\MediaFilePolicy;
use App\Policies\MenuPolicy;
use App\Policies\PostPolicy;
use App\Policies\SurveyPolicy;
use App\Policies\UserPolicy;
use App\Support\AdminRole;
use App\Support\AuditLogger;
use Illuminate\Auth\Events\Login;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Post::observe(PostObserver::class);
        Application::observe(AuditObserver::class);
        Menu::observe(AuditObserver::class);
        GalleryItem::observe(AuditObserver::class);
        CaseStatistic::observe(AuditObserver::class);
        Survey::observe(AuditObserver::class);
        User::observe(AuditObserver::class);
        Setting::observe(AuditObserver::class);

        // Models that change public content but have no audit trail still
        // invalidate public caches (6.3).
        foreach ([MediaFile::class, Collection::class, SippSchedule::class, RssItem::class, YoutubeItem::class, Category::class, Tag::class, PostMedia::class] as $model) {
            $model::observe(PublicCacheObserver::class);
        }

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

        Gate::policy(MediaFile::class, MediaFilePolicy::class);
        Gate::policy(GalleryItem::class, GalleryItemPolicy::class);
        Gate::policy(Post::class, PostPolicy::class);
        Gate::policy(Menu::class, MenuPolicy::class);
        Gate::policy(User::class, UserPolicy::class);
        Gate::policy(Application::class, ApplicationPolicy::class);
        Gate::policy(Survey::class, SurveyPolicy::class);
        Gate::policy(CaseStatistic::class, CaseStatisticPolicy::class);
        Gate::policy(Collection::class, CollectionPolicy::class);

        // Declared abilities mirroring the admin.role route tiers — used by
        // Filament pages since route middleware cannot guard panel pages.
        Gate::define('manage-system', fn (?User $user): bool => AdminRole::isAdminIt($user));
        Gate::define('manage-content', fn (?User $user): bool => AdminRole::isContentRole($user));
    }
}
