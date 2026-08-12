<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use App\Support\HomepagePayload;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Cache;

class ChromeController extends Controller
{
    public function __invoke(): JsonResponse
    {
        $payload = Cache::remember('chrome:payload', 55, function (): array {
            return [
                'settings' => Setting::publicMap(),
                'navigation' => [
                    'header' => HomepagePayload::navigation('header'),
                    'footer' => HomepagePayload::navigation('footer'),
                ],
                'visitor_stats' => HomepagePayload::storedVisitorStats(),
            ];
        });

        return response()->json($payload);
    }
}
