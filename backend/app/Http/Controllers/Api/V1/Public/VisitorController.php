<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\TrackVisitorRequest;
use App\Models\VisitorEvent;
use App\Support\Visitors\VisitorStatsService;
use Illuminate\Http\JsonResponse;

class VisitorController extends Controller
{
    public function store(TrackVisitorRequest $request, VisitorStatsService $visitors): JsonResponse
    {
        $data = $request->validated();

        if ($visitors->shouldIgnore($request)) {
            return response()->json(['status' => 'ignored'], 202);
        }

        VisitorEvent::query()->create([
            'session_hash' => $visitors->sessionHash($request, $data['path']),
            'path' => $data['path'],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'referer' => $data['referer'] ?? null,
            'visited_at' => now(),
        ]);

        $visitors->clearHomepageCache();

        return response()->json(['status' => 'recorded'], 202);
    }
}
