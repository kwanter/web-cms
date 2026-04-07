<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'name' => config('app.name'),
        'status' => 'ok',
        'admin' => url('/admin'),
        'api' => url('/api/v1/public/homepage'),
    ]);
})->name('home');

// Auth redirect route — prevents Sanctum's "Route [login] not defined" error
Route::get('/login', fn () => redirect('/admin/login'))->name('login');
