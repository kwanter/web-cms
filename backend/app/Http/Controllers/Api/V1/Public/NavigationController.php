<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Support\HomepagePayload;
use Illuminate\Http\JsonResponse;

class NavigationController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json([
            'header' => HomepagePayload::navigation('header'),
            'footer' => HomepagePayload::navigation('footer'),
        ]);
    }
}
