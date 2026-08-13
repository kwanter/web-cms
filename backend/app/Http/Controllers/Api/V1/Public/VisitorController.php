<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\TrackVisitorRequest;
use App\Models\VisitorEvent;
use App\Services\Visitors\VisitorStatsService;
use Illuminate\Http\JsonResponse;

class VisitorController extends Controller
{
    public function store(TrackVisitorRequest $request, VisitorStatsService $visitors): JsonResponse
    {
        $data = $request->validated();

        if ($visitors->shouldIgnore($request)) {
            return response()->json(['status' => 'ignored'], 202);
        }

        // PII minimization (audit F8): store a keyed-HMAC pseudonym of the IP
        // (fits string(45)) and a coarse UA family instead of the raw values.
        // session_hash is itself a keyed HMAC, so no plain SHA-256 is stored.
        VisitorEvent::query()->create([
            'session_hash' => $visitors->sessionHash($request, $data['path']),
            'path' => $data['path'],
            'ip_address' => $visitors->ipPseudonym($request),
            'user_agent' => $visitors->minimizedUserAgent($request),
            // AUD-43: referer may carry PII in the query string (e.g. search
            // terms) — strip it and cap length before persisting.
            'referer' => isset($data['referer']) ? substr(strtok($data['referer'], '?') ?: $data['referer'], 0, 255) : null,
            'visited_at' => now(),
        ]);

        return response()->json(['status' => 'recorded'], 202);
    }
}
