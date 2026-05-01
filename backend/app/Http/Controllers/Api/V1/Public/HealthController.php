<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class HealthController
{
    public function __invoke(): JsonResponse
    {
        if (app()->isDownForMaintenance()) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
            ], 503);
        }

        $enabled = Cache::remember('maintenance_enabled', 10, fn () => Setting::value('maintenance_enabled', false));

        if ($enabled) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
            ], 200);
        }

        return response()->json([
            'status' => 'ok',
            'maintenance' => false,
            'message' => null,
        ]);
    }
}
