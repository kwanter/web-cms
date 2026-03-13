<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Support\HomepagePayload;
use Illuminate\Http\JsonResponse;

class HomepageController extends Controller
{
    public function __invoke(): JsonResponse
    {
        return response()->json(HomepagePayload::make());
    }
}
