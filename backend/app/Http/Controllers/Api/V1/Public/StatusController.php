<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Models\Setting;
use App\Services\SystemHealth\HealthCheckService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StatusController
{
    public function __construct(
        private readonly HealthCheckService $healthCheck,
    ) {}

    public function __invoke(Request $request): JsonResponse
    {
        if (! (bool) Setting::value('status_page_enabled', false)) {
            return response()->json([
                'status' => 'disabled',
                'message' => 'Status page is not enabled.',
            ], 503);
        }

        $expected = (string) Setting::value('status_page_token', '');
        $provided = (string) $request->header('X-Status-Token', '');

        if ($expected === '' || ! hash_equals($expected, $provided)) {
            return response()->json([
                'status' => 'unauthorized',
                'message' => 'Invalid or missing status token.',
            ], 401);
        }

        return response()->json($this->healthCheck->all());
    }
}
