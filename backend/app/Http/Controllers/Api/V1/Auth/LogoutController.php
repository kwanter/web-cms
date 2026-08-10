<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Auth;

class LogoutController
{
    /**
     * Invalidate the current session.
     */
    public function __invoke(): JsonResponse
    {
        $user = Auth::guard('web')->user();

        if ($user instanceof User) {
            AuditLogger::log('logout', 'auth', $user);
        }

        Auth::guard('web')->logout();

        request()->session()->invalidate();
        request()->session()->regenerateToken();

        return response()->json([
            'message' => 'Logout berhasil.',
        ]);
    }
}
