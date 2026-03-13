<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Application;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ApplicationController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        return response()->json(
            Application::query()
                ->active()
                ->when(
                    $request->string('location')->isNotEmpty(),
                    fn ($query) => $query->where('location', $request->string('location')->value())
                )
                ->get()
        );
    }
}
