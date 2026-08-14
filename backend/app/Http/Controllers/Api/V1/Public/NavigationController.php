<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Services\HomepageService;
use Illuminate\Http\JsonResponse;

class NavigationController extends Controller
{
    use CachesPublicResponses;

    public function __construct(
        private readonly HomepageService $homepageService,
    ) {}

    public function __invoke(): JsonResponse
    {
        return response()->json($this->cachePublicly('navigation', function (): array {
            return [
                'header' => $this->homepageService->navigation('header'),
                'footer' => $this->homepageService->navigation('footer'),
            ];
        }));
    }
}
