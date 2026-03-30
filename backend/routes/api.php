<?php

use App\Http\Controllers\Api\V1\Public\ApplicationController;
use App\Http\Controllers\Api\V1\Public\CaseStatisticController;
use App\Http\Controllers\Api\V1\Public\GalleryController;
use App\Http\Controllers\Api\V1\Public\HomepageController;
use App\Http\Controllers\Api\V1\Public\JadwalSidangController;
use App\Http\Controllers\Api\V1\Public\NavigationController;
use App\Http\Controllers\Api\V1\Public\PageController;
use App\Http\Controllers\Api\V1\Public\PostController;
use App\Http\Controllers\Api\V1\Public\PreviewPageController;
use App\Http\Controllers\Api\V1\Public\PreviewPostController;
use App\Http\Controllers\Api\V1\Public\SearchController;
use App\Http\Controllers\Api\V1\Public\SurveyController;
use App\Http\Controllers\Api\V1\Public\VisitorController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1/public')->middleware(['throttle:api', 'cache.headers'])->group(function (): void {
    Route::get('/navigation', NavigationController::class);
    Route::get('/homepage', HomepageController::class);
    Route::get('/posts', [PostController::class, 'index']);
    Route::get('/posts/{post:slug}', [PostController::class, 'show']);
    Route::get('/pages/{post:slug}', PageController::class);
    Route::get('/applications', ApplicationController::class);
    Route::get('/gallery', GalleryController::class);
    Route::get('/case-statistics', CaseStatisticController::class);
    Route::get('/surveys/latest', SurveyController::class);
    Route::get('/search', SearchController::class)->middleware('throttle:30,1');
    Route::get('/jadwal-sidang', JadwalSidangController::class);
    Route::get('/previews/posts/{post}', PreviewPostController::class)
        ->name('api.v1.public.previews.posts');
    Route::get('/previews/pages/{post}', PreviewPageController::class)
        ->name('api.v1.public.previews.pages');
    Route::post('/visitors', [VisitorController::class, 'store'])->middleware('throttle:10,1');
});
