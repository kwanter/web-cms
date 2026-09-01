<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Requests\Api\V1\Auth\LoginRequest;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class LoginController
{
    /**
     * Authenticate user with NIP and password.
     *
     * @throws ValidationException
     */
    public function __invoke(LoginRequest $request): JsonResponse
    {
        $credentials = $request->validated();

        if (! User::query()->where('nip', $credentials['nip'])->exists()) {
            // Equalize response timing with the bcrypt path for unknown NIPs.
            Hash::make(Str::random(12));
        }

        if (! Auth::guard('web')->attempt($credentials)) {
            AuditLogger::log('login_failed', 'auth');

            throw ValidationException::withMessages([
                'nip' => ['NIP atau password tidak valid.'],
            ]);
        }

        $user = Auth::guard('web')->user();

        if (! $user->is_active) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            throw ValidationException::withMessages([
                'nip' => ['Akun tidak aktif.'],
            ]);
        }

        $request->session()->regenerate();

        // last_login_at is written by the Login event listener
        // (AppServiceProvider) via saveQuietly — an update() here would fire
        // AuditObserver + PublicCacheInvalidator on every login.

        return response()->json([
            'user' => [
                'id' => $user->id,
                'nip' => $user->nip,
                'name' => $user->name,
                'role' => $user->role,
                'last_login_at' => $user->last_login_at?->toIso8601String(),
            ],
            'message' => 'Login berhasil.',
        ]);
    }
}
