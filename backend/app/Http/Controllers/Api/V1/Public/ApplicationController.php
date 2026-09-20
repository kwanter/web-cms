<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Public\PublicApplicationResource;
use App\Models\Application;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ApplicationController extends Controller
{
    public function __invoke(Request $request): AnonymousResourceCollection
    {
        $applications = Application::query()
            ->active()
            ->when(
                $request->string('location')->isNotEmpty(),
                fn ($query) => $query->where('location', $request->string('location')->value())
            )
            ->get();

        // Typed envelope: {data: [...]} — Scramble can introspect the
        // collection, closing the unknown[] spec gap (audit P3 follow-up).
        return PublicApplicationResource::collection($applications);
    }
}
