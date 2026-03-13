<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\VisitorEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class VisitorController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'path' => ['required', 'string', 'max:255'],
            'referer' => ['nullable', 'string', 'max:255'],
        ]);

        VisitorEvent::query()->create([
            'session_hash' => hash('sha256', implode('|', [
                $request->ip(),
                $request->userAgent(),
                Str::limit($data['path'], 50, ''),
            ])),
            'path' => $data['path'],
            'ip_address' => $request->ip(),
            'user_agent' => $request->userAgent(),
            'referer' => $data['referer'] ?? null,
            'visited_at' => now(),
        ]);

        return response()->json(['status' => 'recorded'], 202);
    }
}
