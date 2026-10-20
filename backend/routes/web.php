<?php

use App\Http\Controllers\Admin\CutoverNonceController;
use App\Http\Controllers\PdfDeliveryController;
use App\Http\Middleware\CutoverNonceProvenance;
use App\Http\Middleware\EnsureApiHost;
use Filament\Http\Middleware\Authenticate;
use Filament\Http\Middleware\DispatchServingFilamentEvent;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'name' => config('app.name'),
        'status' => 'ok',
    ]);
})->middleware(EnsureApiHost::class.':public')->name('home');

// Auth redirect route — prevents Sanctum's "Route [login] not defined" error
Route::get('/login', fn () => redirect('/admin/login'))
    ->middleware(EnsureApiHost::class.':cms')
    ->name('login');

Route::get('/storage/{path}', PdfDeliveryController::class)
    ->where('path', '.*')
    ->middleware([EnsureApiHost::class.':public', 'throttle:public-read'])
    ->name('storage.pdf');

/*
|--------------------------------------------------------------------------
| Cutover Nonce Authority (T07) — dedicated POST routes
|--------------------------------------------------------------------------
|
| These routes use the `web` middleware group (session, cookies, CSRF) as the
| base — which Laravel's test infrastructure integrates with for consistent
| sessions — plus the Filament panel middleware stack and a route-specific
| CSRF provenance middleware that creates an unforgeable signed marker AFTER
| token validation.
|
| Middleware order:
| 1. `web` group — EncryptCookies, StartSession, VerifyCsrfToken, etc.
| 2. AuthenticateSession — Filament session authentication binding
| 3. DispatchServingFilamentEvent — Filament panel setup
| 4. Authenticate — Filament guard
| 5. CutoverNonceProvenance:{action} — signed provenance after CSRF
|
*/
// Admin-only authority routes: Filament auth plus the admin_it role gate.
// staff_humas must never reach nonce issuance/cutover control.
Route::prefix('admin/cutover')->middleware([
    EnsureApiHost::class.':cms',
    'web',
    DispatchServingFilamentEvent::class,
    Authenticate::class,
    'admin.role:admin_it',
])->group(function (): void {
    Route::post('/issue', [CutoverNonceController::class, 'issue'])
        ->middleware(CutoverNonceProvenance::class.':issue')
        ->name('admin.cutover.issue');

    Route::post('/activate', [CutoverNonceController::class, 'activate'])
        ->middleware(CutoverNonceProvenance::class.':activate')
        ->name('admin.cutover.activate');

    Route::post('/cutover', [CutoverNonceController::class, 'cutover'])
        ->middleware(CutoverNonceProvenance::class.':cutover')
        ->name('admin.cutover.cutover');

    Route::post('/rollback', [CutoverNonceController::class, 'rollback'])
        ->middleware(CutoverNonceProvenance::class.':rollback')
        ->name('admin.cutover.rollback');

    Route::post('/resume', [CutoverNonceController::class, 'resume'])
        ->middleware(CutoverNonceProvenance::class.':resume')
        ->name('admin.cutover.resume');
});
