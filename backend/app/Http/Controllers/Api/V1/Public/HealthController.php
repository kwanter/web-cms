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
        // Application clock used for signature validation — release preflight
        // compares this value (not a generic proxy Date header) with runner time.
        $serverTimeUnix = Date::now()->getTimestamp();

        // Check if API shared secret is configured
        // If not, the site is in maintenance mode until properly configured
        if (empty(config('app.api_shared_secret'))) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => 'Site is not yet configured. Please set the API shared secret.',
                'server_time_unix' => $serverTimeUnix,
            ], 503);
        }

        if (app()->isDownForMaintenance()) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
                'server_time_unix' => $serverTimeUnix,
            ], 503);
        }

        $enabled = Cache::remember('maintenance_enabled', 10, fn () => Setting::value('maintenance_enabled', false));

        if ($enabled) {
            return response()->json([
                'status' => 'maintenance',
                'maintenance' => true,
                'message' => Setting::value('maintenance_message'),
                'server_time_unix' => $serverTimeUnix,
            ], 200);
        }

        return response()->json([
            'status' => 'ok',
            'maintenance' => false,
            'message' => null,
            'server_time_unix' => $serverTimeUnix,
        ]);
    }
}
