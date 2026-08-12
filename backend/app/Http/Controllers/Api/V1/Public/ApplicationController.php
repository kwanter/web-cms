<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicApplicationResource;
use App\Models\Application;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ApplicationController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $applications = Application::query()
            ->active()
            ->when(
                $request->string('location')->isNotEmpty(),
                fn ($query) => $query->where('location', $request->string('location')->value())
            )
            ->get();

        // ponytail: ->resolve() returns the bare array (no {data: ...} wrap) to
        // match the existing public wire shape — upgrade path: switch to
        // response() and document the envelope change in Task 7 codegen.
        return response()->json(PublicApplicationResource::collection($applications)->resolve());
    }
}
