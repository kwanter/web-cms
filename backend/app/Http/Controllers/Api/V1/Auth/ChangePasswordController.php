<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\SippPushToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\PersonalAccessToken;

class ChangePasswordController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'current_password' => ['required', 'string', 'current_password:web'],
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

            // Revoke non-push personal access tokens; isolated office-LAN SIPP
            // push tokens remain scoped exclusively to the push-import routes.
            $user->tokens()->each(static function (PersonalAccessToken $token): void {
                if (! in_array(SippPushToken::ABILITY, (array) $token->abilities, true)) {
                    $token->delete();
                }
            });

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
