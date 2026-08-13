<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Services\HomepageService;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class ChromeController extends Controller
{
    public function __construct(
        private readonly HomepageService $homepageService,
        private readonly VisitorStatsService $visitorStatsService,
    ) {}

    public function __invoke(): JsonResponse
    {
        $payload = Cache::remember('chrome:payload', 55, function (): array {
            return [
                'settings' => Setting::publicMap(),
                'navigation' => [
                    'header' => $this->homepageService->navigation('header'),
                    'footer' => $this->homepageService->navigation('footer'),
                ],
                'visitor_stats' => $this->visitorStatsService->snapshot(),
            ];
        });

        return response()->json($payload);
    }
}
