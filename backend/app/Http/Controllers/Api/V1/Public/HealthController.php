<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Date;

class HealthController
{
    public function __invoke(): JsonResponse
    {
        $serverTime = Date::now()->setTimezone('Asia/Makassar')->toIso8601String();

        // Check if API shared secret is configured
        // If not, the site is in maintenance mode until properly configured
        if (empty(config('app.api_shared_secret'))) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => 'Site is not yet configured. Please set the API shared secret.',
                'server_time' => $serverTime,
            ], 503);
        }

        if (app()->isDownForMaintenance()) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
                'server_time' => $serverTime,
            ], 503);
        }

        $enabled = Cache::remember('maintenance_enabled', 10, fn () => Setting::value('maintenance_enabled', false));

        if ($enabled) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
                'server_time' => $serverTime,
            ], 200);
        }

        return response()->json([
            'status' => 'ok',
            'maintenance' => false,
            'message' => null,
            'server_time' => $serverTime,
        ]);
    }
}
