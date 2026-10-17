<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class ChangePasswordController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = $request->user();
        if (! ($user instanceof User)) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $userConnection = $user->getConnectionName() ?: DB::getDefaultConnection();
        $sessionConnection = config('session.connection') ?: DB::getDefaultConnection();

        if (config('session.driver') === 'database' && $sessionConnection !== $userConnection) {
            return response()->json([
                'message' => 'Password change is temporarily unavailable.',
            ], 503);
        }

        DB::connection($userConnection)->transaction(function () use ($user, $validated, $sessionConnection): void {
            $user->forceFill(['password' => $validated['password']])->save();

            if (config('session.driver') === 'database') {
                DB::connection($sessionConnection)
                    ->table(config('session.table'))
                    ->where('user_id', $user->getAuthIdentifier())
                    ->delete();
            }
        });

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json([
            'message' => 'Password berhasil diubah. Silakan login kembali.',
        ]);
    }
}
