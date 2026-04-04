<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SettingController extends Controller
{
    public function index(): JsonResponse
    {
        $settings = Setting::query()
            ->orderBy('group')
            ->orderBy('key')
            ->get(['id', 'group', 'key', 'value', 'is_public'])
            ->groupBy('group')
            ->map(
                fn ($group) => $group->map(
                    fn (Setting $setting) => [
                        'id' => $setting->id,
                        'key' => $setting->key,
                        'value' => $setting->value,
                        'is_public' => $setting->is_public,
                    ]
                )->values()
            );

        return response()->json($settings);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'settings' => ['required', 'array'],
            'settings.*.key' => ['required', 'string', 'max:255'],
            'settings.*.value' => ['nullable'],
        ]);

        $keys = collect($validated['settings'])->pluck('key');
        $existing = Setting::query()->whereIn('key', $keys)->pluck('id', 'key');

        DB::transaction(function () use ($validated, $existing): void {
            foreach ($validated['settings'] as $item) {
                if ($existing->has($item['key'])) {
                    Setting::query()
                        ->where('key', $item['key'])
                        ->update(['value' => $item['value']]);
                }
            }
        });

        return response()->json(['message' => 'Settings updated successfully.']);
    }
}
