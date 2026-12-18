<?php

use App\Http\Controllers\Api\V1\Admin\AdminRssController;
use App\Http\Controllers\Api\V1\Admin\AdminSippScheduleController;
use App\Http\Controllers\Api\V1\Admin\AdminVisitorController;
use App\Http\Controllers\Api\V1\Admin\AdminYoutubeFeedController;
use App\Http\Controllers\Api\V1\Admin\AuditLogController;
use App\Http\Controllers\Api\V1\Admin\ChunkedMediaUploadController;
use App\Http\Controllers\Api\V1\Admin\CollectionController;
use App\Http\Controllers\Api\V1\Admin\DashboardController;
use App\Http\Controllers\Api\V1\Admin\HomepageSlideController;
use App\Http\Controllers\Api\V1\Admin\MediaFileController;
use App\Http\Controllers\Api\V1\Admin\MenuController;
use App\Http\Controllers\Api\V1\Admin\PersonnelProfileController;
use App\Http\Controllers\Api\V1\Admin\PostController as AdminPostController;
use App\Http\Controllers\Api\V1\Admin\SettingController;
use App\Http\Controllers\Api\V1\Admin\SystemUpdateController;
use App\Http\Controllers\Api\V1\Admin\UploadController;
use App\Http\Controllers\Api\V1\Admin\UserController;
use App\Http\Controllers\Api\V1\Admin\WordPressImportController;
use App\Http\Controllers\Api\V1\Auth\ChangePasswordController;
use App\Http\Controllers\Api\V1\Auth\CsrfTokenController;
use App\Http\Controllers\Api\V1\Auth\LoginController;
use App\Http\Controllers\Api\V1\Auth\LogoutController;
use App\Http\Controllers\Api\V1\Auth\MeController;
use App\Http\Controllers\Api\V1\Public\ApplicationController;
use App\Http\Controllers\Api\V1\Public\CaseStatisticController;
use App\Http\Controllers\Api\V1\Public\ChromeController;
use App\Http\Controllers\Api\V1\Public\GalleryController;
use App\Http\Controllers\Api\V1\Public\HealthController;
use App\Http\Controllers\Api\V1\Public\HomepageController;
use App\Http\Controllers\Api\V1\Public\JadwalSidangController;
use App\Http\Controllers\Api\V1\Public\NavigationController;
use App\Http\Controllers\Api\V1\Public\PageController;
use App\Http\Controllers\Api\V1\Public\PostController;
use App\Http\Controllers\Api\V1\Public\PreviewPageController;
use App\Http\Controllers\Api\V1\Public\PreviewPostController;
use App\Http\Controllers\Api\V1\Public\RssController;
use App\Http\Controllers\Api\V1\Public\SearchController;
use App\Http\Controllers\Api\V1\Public\StatusController;
use App\Http\Controllers\Api\V1\Public\SurveyController;
use App\Http\Controllers\Api\V1\Public\VisitorController;
use App\Http\Middleware\EnsureApiHost;
use Illuminate\Support\Facades\Route;

// Auth routes (stateful Sanctum SPA authentication - requires web middleware for sessions)
Route::prefix('v1/auth')->middleware([EnsureApiHost::class.':cms', 'web', 'throttle:api'])->group(function (): void {
    Route::get('/csrf-token', CsrfTokenController::class)
        ->name('api.v1.auth.csrf-token');
    Route::post('/login', LoginController::class)
        ->middleware(['throttle:login', 'throttle:login-ip'])
        ->name('api.v1.auth.login');
    Route::post('/logout', LogoutController::class)
        ->middleware(['auth:sanctum', 'session.only'])
        ->name('api.v1.auth.logout');
    Route::get('/user', MeController::class)
        ->middleware(['auth:sanctum', 'session.only'])
        ->name('api.v1.auth.user');
    Route::put('/password', ChangePasswordController::class)
        ->middleware(['auth:sanctum', 'session.only', 'admin.role'])
        ->name('api.v1.auth.password');
});

// Push-import endpoints for the office-LAN `sipp:push` runner. Deliberately
// OUTSIDE the `web` group below: that client authenticates with a Sanctum
// personal access token and has no session, so the session + CSRF middleware the
// rest of the admin API depends on can never be satisfied — production answered
// 419 CSRF mismatch for a valid token. Staying stateless also means a logged-in
// admin's browser cannot drive these write endpoints cross-site.
Route::prefix('v1/admin')->middleware([EnsureApiHost::class.':cms', 'auth:sanctum', 'sipp.push.ability', 'throttle:api'])->group(function (): void {
    Route::post('sipp-schedules/import', [AdminSippScheduleController::class, 'import'])
        ->middleware('admin.role:admin_it');

    Route::get('case-statistics/import-capabilities', [App\Http\Controllers\Api\V1\Admin\CaseStatisticController::class, 'importCapabilities'])
        ->middleware('admin.role:admin_it');

    Route::post('case-statistics/import', [App\Http\Controllers\Api\V1\Admin\CaseStatisticController::class, 'import'])
        ->middleware('admin.role:admin_it');
});

// Admin API routes (requires Sanctum session auth + admin role; PATs rejected)
Route::prefix('v1/admin')->middleware([EnsureApiHost::class.':cms', 'web', 'auth:sanctum', 'session.only', 'admin.role', 'admin.staff-area', 'throttle:api'])->group(function (): void {
    // Dashboard
    Route::get('/dashboard/stats', [DashboardController::class, 'stats']);

    // Posts CRUD — the postType route default scopes PostController to
    // type=post (see PostController::postType()). Explicit routes instead of
    // apiResource because group-level defaults() does not exist and closure
    // middleware would break route:cache (prod runs it via cpanel-deploy).
    Route::get('posts', [AdminPostController::class, 'index'])->name('posts.index')->defaults('postType', 'post');
    Route::post('posts', [AdminPostController::class, 'store'])->name('posts.store')->defaults('postType', 'post');
    Route::get('posts/{post}', [AdminPostController::class, 'show'])->name('posts.show')->defaults('postType', 'post');
    Route::match(['put', 'patch'], 'posts/{post}', [AdminPostController::class, 'update'])->name('posts.update')->defaults('postType', 'post');
    Route::delete('posts/{post}', [AdminPostController::class, 'destroy'])->defaults('postType', 'post');
    Route::post('posts/{post}/restore', [AdminPostController::class, 'restore'])
        ->withTrashed()
        ->defaults('postType', 'post');
    Route::post('posts/{post}/duplicate', [AdminPostController::class, 'duplicate'])->name('posts.duplicate')->defaults('postType', 'post');
    Route::get('posts/{post}/preview', [AdminPostController::class, 'preview'])->defaults('postType', 'post');
    Route::post('uploads/image', [UploadController::class, 'uploadImage']);
    Route::post('uploads/attachment', [UploadController::class, 'uploadAttachment']);

    // Pages CRUD — same PostController scoped to type=page. The wildcard
    // stays {post} so implicit binding feeds the Post $post signature.
    Route::get('pages', [AdminPostController::class, 'index'])->name('pages.index')->defaults('postType', 'page');
    Route::post('pages', [AdminPostController::class, 'store'])->name('pages.store')->defaults('postType', 'page');
    Route::get('pages/{post}', [AdminPostController::class, 'show'])->name('pages.show')->defaults('postType', 'page');
    Route::match(['put', 'patch'], 'pages/{post}', [AdminPostController::class, 'update'])->name('pages.update')->defaults('postType', 'page');
    Route::delete('pages/{post}', [AdminPostController::class, 'destroy'])->defaults('postType', 'page');
    Route::post('pages/{post}/restore', [AdminPostController::class, 'restore'])
        ->withTrashed()
        ->defaults('postType', 'page');
    Route::post('pages/{post}/duplicate', [AdminPostController::class, 'duplicate'])->name('pages.duplicate')->defaults('postType', 'page');
    Route::get('pages/{post}/preview', [AdminPostController::class, 'preview'])->defaults('postType', 'page');

    // Gallery CRUD
    // Static trash routes MUST come before apiResource to avoid {gallery_item} matching "trash".
    Route::get('gallery/trash', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'trash']);
    Route::delete('gallery/empty-trash', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'emptyTrash'])->middleware('admin.role:admin_it');
    Route::post('gallery/bulk-force-delete', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'bulkForceDelete'])->middleware('admin.role:admin_it');
    // Restore must come before the resource and use withTrashed() so the
    // soft-deleted model binds. Both admin tiers can reach it (group admin.role
    // middleware); GalleryItemPolicy::restore gates the actual restore.
    Route::post('gallery/{gallery_item}/restore', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'restore'])
        ->withTrashed();
    Route::apiResource('gallery', App\Http\Controllers\Api\V1\Admin\GalleryController::class)->except(['destroy'])->parameter('gallery', 'gallery_item');
    Route::post('gallery/batch', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'storeBatch']);
    Route::delete('gallery/{gallery_item}', [App\Http\Controllers\Api\V1\Admin\GalleryController::class, 'destroy']);

    // Menus CRUD — admin_it only (navigation structure is admin-controlled)
    Route::put('menus/reorder', [MenuController::class, 'reorder'])->middleware('admin.role:admin_it');
    Route::apiResource('menus', MenuController::class)->middleware('admin.role:admin_it');

    // Personnel profiles — organizational appointments are managed by Admin IT.
    Route::apiResource('personnel-profiles', PersonnelProfileController::class)
        ->parameters(['personnel-profiles' => 'personnelProfile'])
        ->middleware('admin.role:admin_it');

    // Homepage slides are managed by Admin IT and reference shared media.
    Route::apiResource('homepage-slides', HomepageSlideController::class)
        ->parameters(['homepage-slides' => 'homepageSlide'])
        ->middleware('admin.role:admin_it');

    // Applications CRUD — admin_it only
    Route::apiResource('applications', App\Http\Controllers\Api\V1\Admin\ApplicationController::class)->except(['destroy'])->middleware('admin.role:admin_it');
    Route::delete('applications/{application}', [App\Http\Controllers\Api\V1\Admin\ApplicationController::class, 'destroy'])->middleware('admin.role:admin_it');

    // Surveys CRUD
    Route::apiResource('surveys', App\Http\Controllers\Api\V1\Admin\SurveyController::class)->except(['destroy']);
    Route::delete('surveys/{survey}', [App\Http\Controllers\Api\V1\Admin\SurveyController::class, 'destroy']);

    // Case Statistics CRUD, admin_it only (sensitive judicial data)
    Route::post('case-statistics/sync', [App\Http\Controllers\Api\V1\Admin\CaseStatisticController::class, 'sync'])->middleware('admin.role:admin_it');
    Route::apiResource('case-statistics', App\Http\Controllers\Api\V1\Admin\CaseStatisticController::class)->except(['destroy'])->middleware('admin.role:admin_it');
    Route::delete('case-statistics/{case_statistic}', [App\Http\Controllers\Api\V1\Admin\CaseStatisticController::class, 'destroy'])->middleware('admin.role:admin_it');

    // Users — admin_it only
    Route::apiResource('users', UserController::class)->middleware('admin.role:admin_it');

    // System Updates — admin_it only
    Route::prefix('system-updates')->middleware('admin.role:admin_it')->group(function (): void {
        Route::get('/', [SystemUpdateController::class, 'index']);
        Route::post('/check', [SystemUpdateController::class, 'check']);
        Route::post('/install', [SystemUpdateController::class, 'install']);
        // Legacy in-place rollback route removed in TICKET-11 (ADR-005); V2
        // rollback is handled via the Filament cutover UI.
        Route::get('/{systemUpdate}', [SystemUpdateController::class, 'show']);
    });

    // WordPress Import, admin_it only, sync-limited MVP.
    // Gated: 404 when config('services.wordpress.import_enabled') is false
    // (WORDPRESS_IMPORT_ENABLED, default false) — fossilized one-shot
    // migration tooling (round-7).
    Route::prefix('wordpress-import')->middleware('admin.role:admin_it', 'wordpress-import.enabled')->group(function (): void {
        Route::get('/status', [WordPressImportController::class, 'status']);
        Route::post('/analyze', [WordPressImportController::class, 'analyze']);
        Route::post('/dry-run', [WordPressImportController::class, 'dryRun']);
        Route::post('/import', [WordPressImportController::class, 'import']);
        Route::post('/import-media', [WordPressImportController::class, 'importMedia']);
        Route::get('/runs/{importRun}', [WordPressImportController::class, 'show']);
    });

    // Audit Logs — read-only, admin_it only (AUD-18: trail may contain
    // sensitive user/settings context not appropriate for staff_humas)
    Route::get('audit-logs', [AuditLogController::class, 'index'])->middleware('admin.role:admin_it');
    Route::get('audit-logs/{audit_log}', [AuditLogController::class, 'show'])->middleware('admin.role:admin_it');

    // Settings — admin_it only
    Route::get('settings', [SettingController::class, 'index'])->middleware('admin.role:admin_it');
    Route::put('settings', [SettingController::class, 'update'])->middleware('admin.role:admin_it');

    // SIPP Schedules — view (both roles), sync (admin_it only — outbound HTTP to third party)
    Route::prefix('sipp-schedules')->group(function (): void {
        Route::get('/', [AdminSippScheduleController::class, 'index']);
        Route::get('/status', [AdminSippScheduleController::class, 'status']);
        Route::post('/ping', [AdminSippScheduleController::class, 'ping'])
            ->middleware('admin.role:admin_it');
        // Token issuance for that machine, dashboard-side (hosting has no terminal).
        Route::post('/push-token', [AdminSippScheduleController::class, 'issuePushToken'])
            ->middleware('admin.role:admin_it');
        Route::post('/sync', [AdminSippScheduleController::class, 'sync'])
            ->middleware('admin.role:admin_it');
    });

    // Collection reads are available to staff_humas; writes stay admin_it-only.
    Route::get('collections', [CollectionController::class, 'index']);
    Route::get('collections/{collection}', [CollectionController::class, 'show']);
    Route::get('collections/{collection}/media', [CollectionController::class, 'media']);
    Route::apiResource('collections', CollectionController::class)
        ->only(['store', 'update', 'destroy'])
        ->middleware('admin.role:admin_it');
    Route::post('collections/{collection}/media', [CollectionController::class, 'addMedia'])->middleware('admin.role:admin_it');
    Route::delete('collections/{collection}/media', [CollectionController::class, 'removeMedia'])->middleware('admin.role:admin_it');

    // File Manager — both roles can view/upload, only admin_it can delete
    // Static routes MUST come before apiResource to avoid {mediaFile} matching "trash"/"stats"
    Route::get('media-files/stats', [MediaFileController::class, 'stats']);
    Route::get('media-files/trash', [MediaFileController::class, 'getTrash']);
    Route::post('media-files/empty-trash', [MediaFileController::class, 'emptyTrash'])->middleware('admin.role:admin_it');
    Route::post('media-files/bulk-delete', [MediaFileController::class, 'bulkDelete'])->middleware('admin.role:admin_it');
    Route::post('media-files/bulk-force-delete', [MediaFileController::class, 'bulkForceDelete'])->middleware('admin.role:admin_it');
    Route::post('media-files/bulk-restore', [MediaFileController::class, 'bulkRestore']);
    Route::post('media-files/bulk-favorite', [MediaFileController::class, 'bulkFavorite']);
    Route::post('media-files/bulk-trash', [MediaFileController::class, 'bulkTrash']);
    Route::post('media-files/bulk-download', [MediaFileController::class, 'bulkDownload']);
    Route::post('media-files/bulk-rename', [MediaFileController::class, 'bulkRename']);
    Route::get('media-files/resolve-pdf', [MediaFileController::class, 'resolvePdf']);
    Route::post('media-files/uploads', [ChunkedMediaUploadController::class, 'init']);
    Route::post('media-files/uploads/{uploadId}/chunks/{chunkIndex}', [ChunkedMediaUploadController::class, 'uploadChunk'])
        ->whereNumber('chunkIndex');
    Route::post('media-files/uploads/{uploadId}/complete', [ChunkedMediaUploadController::class, 'complete']);
    Route::delete('media-files/uploads/{uploadId}', [ChunkedMediaUploadController::class, 'abort']);
    Route::apiResource('media-files', MediaFileController::class)->only(['index', 'store', 'show'])->except(['destroy']);
    Route::patch('media-files/{mediaFile}', [MediaFileController::class, 'update']);
    Route::delete('media-files/{mediaFile}', [MediaFileController::class, 'destroy'])->middleware('admin.role:admin_it');
    Route::post('media-files/{mediaFile}/trash', [MediaFileController::class, 'trash'])
        ->withTrashed();
    Route::post('media-files/{mediaFile}/restore', [MediaFileController::class, 'restore'])
        ->withTrashed();
    Route::get('media-files/{mediaFile}/usage', [MediaFileController::class, 'usage']);
    Route::patch('media-files/{mediaFile}/rename', [MediaFileController::class, 'rename']);
    Route::post('media-files/{mediaFile}/replace', [MediaFileController::class, 'replace']);
    Route::get('media-files/{mediaFile}/download', [MediaFileController::class, 'download']);

    // RSS Feeds — view (both roles), sync (admin_it only — outbound HTTP to third party)
    Route::prefix('rss-feeds')->group(function (): void {
        Route::get('/', [AdminRssController::class, 'index']);
        Route::get('/status', [AdminRssController::class, 'status']);
        Route::post('/sync', [AdminRssController::class, 'sync'])
            ->middleware('admin.role:admin_it');
    });

    // YouTube Feed — view (both roles), sync (admin_it only — outbound HTTP to third party)
    Route::prefix('youtube-feed')->group(function (): void {
        Route::get('/', [AdminYoutubeFeedController::class, 'index']);
        Route::get('/status', [AdminYoutubeFeedController::class, 'status']);
        Route::post('/sync', [AdminYoutubeFeedController::class, 'sync'])
            ->middleware('admin.role:admin_it');
    });

    // Visitor Analytics, both roles can view
    Route::prefix('visitors')->group(function (): void {
        Route::get('/overview', [AdminVisitorController::class, 'overview']);
        Route::get('/breakdown', [AdminVisitorController::class, 'breakdown']);
        Route::get('/', [AdminVisitorController::class, 'range']);
    });
});

// Health endpoint (lightweight, auth)
Route::get('v1/health', HealthController::class)->middleware([EnsureApiHost::class.':public', 'throttle:60,1']);

// Status page (token-auth, cached, opt-in via Filament)
Route::get('v1/status', StatusController::class)->name('api.v1.status')->middleware([EnsureApiHost::class.':public', 'throttle:30,1']);
Route::prefix('v1/public')->middleware([EnsureApiHost::class.':public', 'throttle:public-read', 'api.signature', 'cache.headers'])->group(function (): void {
    Route::get('/navigation', NavigationController::class);
    Route::get('/homepage', HomepageController::class);
    Route::get('/chrome', ChromeController::class);
    Route::get('/posts', [PostController::class, 'index']);
    Route::get('/posts/{post:slug}', [PostController::class, 'show']);
    Route::get('/pages/{post:slug}', PageController::class);
    Route::get('/applications', ApplicationController::class);
    Route::get('/gallery', GalleryController::class);
    Route::get('/case-statistics', CaseStatisticController::class);
    Route::get('/surveys/latest', SurveyController::class);
    Route::get('/search', SearchController::class)->middleware('throttle:30,1');
    Route::get('/jadwal-sidang', JadwalSidangController::class);
    Route::get('/rss', [RssController::class, 'index']);
    Route::get('/previews/posts/{post}', PreviewPostController::class)
        ->middleware('signed')
        ->name('api.v1.public.previews.posts');
    Route::get('/previews/pages/{post}', PreviewPageController::class)
        ->middleware('signed')
        ->name('api.v1.public.previews.pages');
    Route::post('/visitors', [VisitorController::class, 'store'])->middleware('throttle:10,1');
});
