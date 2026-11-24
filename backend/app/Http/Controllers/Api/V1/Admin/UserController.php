<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\UserResource;
use App\Models\User;
use App\Support\LikePattern;
use App\Support\SippPushToken;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class UserController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = User::query()->orderBy('name');

        if ($request->filled('search')) {
            $search = LikePattern::contains((string) $request->input('search'));
            $query->where(function ($q) use ($search): void {
                $q->where('name', 'like', $search)
                    ->orWhere('nip', 'like', $search);
            });
        }

        $users = $query->paginate(15);

        return UserResource::collection($users)->response();
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'nip' => ['required', 'digits_between:8,20', 'unique:users,nip'],
            'name' => ['required', 'string', 'max:255'],
            'role' => ['required', 'string', 'in:admin_it,staff_humas'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['required', 'string', 'min:8'],
        ]);

        $validated['password'] = Hash::make($validated['password']);
        $validated['is_active'] = (bool) ($validated['is_active'] ?? true);

        $user = User::query()->create($validated);

        return response()->json(['data' => new UserResource($user)], 201);
    }

    public function show(User $user): JsonResponse
    {
        return response()->json(['data' => new UserResource($user)]);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        $validated = $request->validate([
            'nip' => ['sometimes', 'required', 'digits_between:8,20', 'unique:users,nip,'.$user->id],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'role' => ['sometimes', 'required', 'string', 'in:admin_it,staff_humas'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        if (! empty($validated['password'])) {
            $validated['password'] = Hash::make($validated['password']);
        } else {
            unset($validated['password']);
        }

        if (isset($validated['is_active'])) {
            $validated['is_active'] = (bool) $validated['is_active'];
        }

        // AUD-26: an admin cannot deactivate or re-role their own account,
        // and the last active admin_it can never be demoted or deactivated.
        $actor = $request->user();
        $isSelf = $actor !== null && $actor->getKey() === $user->getKey();

        if ($isSelf && isset($validated['is_active']) && ! $validated['is_active']) {
            return response()->json([
                'message' => 'Tidak dapat menonaktifkan akun sendiri.',
                'errors' => ['is_active' => ['Tidak dapat menonaktifkan akun sendiri.']],
            ], 422);
        }

        if ($isSelf && isset($validated['role']) && $validated['role'] !== $user->role) {
            return response()->json([
                'message' => 'Tidak dapat mengubah role akun sendiri.',
                'errors' => ['role' => ['Tidak dapat mengubah role akun sendiri.']],
            ], 422);
        }

        $demotingAdmin = $user->isAdminIt() && $user->is_active
            && (($validated['role'] ?? $user->role) !== 'admin_it'
                || (isset($validated['is_active']) && ! $validated['is_active']));

        if ($demotingAdmin && ! static::hasOtherActiveAdminIt($user)) {
            return response()->json([
                'message' => 'Harus ada minimal satu admin_it aktif.',
                'errors' => ['role' => ['Harus ada minimal satu admin_it aktif.']],
            ], 422);
        }

        $passwordChanged = isset($validated['password']);
        $deactivated = isset($validated['is_active']) && ! $validated['is_active'];
        $demoted = isset($validated['role']) && $validated['role'] !== $user->role && $validated['role'] !== 'admin_it';

        $user->update($validated);

        if ($deactivated || $demoted) {
            $user->tokens()->delete();
        } elseif ($passwordChanged) {
            $user->tokens()->each(static function (PersonalAccessToken $token): void {
                if (! in_array(SippPushToken::ABILITY, (array) $token->abilities, true)) {
                    $token->delete();
                }
            });
        }

        if (($passwordChanged || $deactivated || $demoted) && config('session.driver') === 'database') {
            DB::connection(config('session.connection') ?: DB::getDefaultConnection())
                ->table(config('session.table'))
                ->where('user_id', $user->getAuthIdentifier())
                ->delete();
        }

        return response()->json(['data' => new UserResource($user)]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        // AUD-26: an admin cannot delete their own account, and the last
        // active admin_it can never be removed (hard-delete).
        $actor = $request->user();

        if ($actor !== null && $actor->getKey() === $user->getKey()) {
            return response()->json([
                'message' => 'Tidak dapat menghapus akun sendiri.',
                'errors' => ['id' => ['Tidak dapat menghapus akun sendiri.']],
            ], 422);
        }

        if ($user->isAdminIt() && $user->is_active && ! static::hasOtherActiveAdminIt($user)) {
            return response()->json([
                'message' => 'Harus ada minimal satu admin_it aktif.',
                'errors' => ['id' => ['Harus ada minimal satu admin_it aktif.']],
            ], 422);
        }

        $user->delete();

        return response()->json(null, 204);
    }

    /**
     * Whether another active admin_it exists besides the given user.
     */
    protected static function hasOtherActiveAdminIt(User $except): bool
    {
        return User::query()
            ->where('role', 'admin_it')
            ->where('is_active', true)
            ->whereKeyNot($except->getKey())
            ->exists();
    }
}
