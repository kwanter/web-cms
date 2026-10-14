<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\Admin\IntegrationRunResource;
use App\Http\Resources\Api\V1\Admin\RssItemResource;
use App\Models\IntegrationRun;
use App\Models\RssItem;
use App\Services\Integrations\IntegrationRunCoordinator;
use App\Services\Integrations\RssSyncService;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AdminRssController extends Controller
{
    public function status(): JsonResponse
    {
        // Dead-process sweep: a "running" row older than the stale threshold
        // is finalized so the dashboard never shows a zombie sync state.
        app(IntegrationRunCoordinator::class)->finalizeStaleRuns('rss');

        $lastRun = IntegrationRun::where('integration_name', 'rss')
            ->orderByDesc('started_at')
            ->orderByDesc('id')
            ->first();

        $totalItems = RssItem::query()->count();

        return response()->json([
            'data' => $lastRun ? new IntegrationRunResource($lastRun) : null,
            'stats' => [
                'total' => $totalItems,
            ],
        ]);
    }

    public function sync(): JsonResponse
    {
        $service = app(RssSyncService::class);

        try {
            $count = $service->sync();
            $lastRun = IntegrationRun::where('integration_name', 'rss')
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
        $query = RssItem::query()->latest('published_at');

        if ($request->filled('search')) {
            $search = LikePattern::contains($request->string('search')->value());
            $query->where(function ($q) use ($search): void {
                $q->where('title', 'like', $search)
                    ->orWhere('source_name', 'like', $search);
            });
        }

        $paginated = $query->paginate(20);

        return RssItemResource::collection($paginated)->response();
    }
}
