<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Support\HomepagePayload;
use Illuminate\Http\JsonResponse;
use Throwable;

class HomepageController extends Controller
{
    public function __invoke(): JsonResponse
    {
        try {
            return response()->json(HomepagePayload::make());
        } catch (Throwable $e) {
            report($e);

            return response()->json([
                'settings' => [],
                'navigation' => [],
                'hero' => [],
                'latest_topics' => [],
                'applications' => [],
                'stats' => [],
                '_error' => 'Homepage unavailable.',
            ], 503);
        }
    }
}
