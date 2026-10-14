<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\IntegrationRunResource;
use App\Http\Resources\Api\V1\Admin\YoutubeItemResource;
use App\Models\IntegrationRun;
use App\Models\YoutubeItem;
use App\Services\Integrations\IntegrationRunCoordinator;
use App\Services\Integrations\IntegrationSettings;
use App\Services\Integrations\YoutubeSyncService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminYoutubeFeedController extends Controller
{
    public function status(): JsonResponse
    {
        // Dead-process sweep: a "running" row older than the stale threshold
        // is finalized so the dashboard never shows a zombie sync state.
        app(IntegrationRunCoordinator::class)->finalizeStaleRuns('youtube');

        $lastRun = IntegrationRun::where('integration_name', 'youtube')
            ->orderByDesc('started_at')
            ->orderByDesc('id')
            ->first();

        return response()->json([
            'feed_url' => IntegrationSettings::youtubeFeedUrl(),
            'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
            'stats' => [
                'total' => YoutubeItem::query()->count(),
                'active' => YoutubeItem::query()->where('is_active', true)->count(),
            ],
        ]);
    }

    public function sync(): JsonResponse
    {
        $service = app(YoutubeSyncService::class);

        try {
            $count = $service->sync();
            $lastRun = IntegrationRun::where('integration_name', 'youtube')
                ->orderByDesc('started_at')
                ->orderByDesc('id')
                ->first();

            return response()->json([
                'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
                'synced_count' => $count,
            ]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'message' => 'Sinkronisasi gagal: '.$e->getMessage(),
            ], 500);
        }
    }

    public function index(Request $request): JsonResponse
    {
        $query = YoutubeItem::query()->latest('published_at');

        if ($request->filled('search')) {
            $search = LikePattern::contains($request->string('search')->value());
            $query->where(function ($q) use ($search): void {
                $q->where('title', 'like', $search)
                    ->orWhere('source_name', 'like', $search);
            });
        }

        $paginated = $query->paginate(20);

        return YoutubeItemResource::collection($paginated)->response();
    }
}
