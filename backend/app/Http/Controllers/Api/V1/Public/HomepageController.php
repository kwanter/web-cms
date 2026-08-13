<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Services\HomepageService;
use Illuminate\Http\JsonResponse;
use Throwable;

class HomepageController extends Controller
{
    public function __construct(
        private readonly HomepageService $homepageService,
    ) {}

    public function __invoke(): JsonResponse
    {
        try {
            return response()->json($this->homepageService->make());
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
