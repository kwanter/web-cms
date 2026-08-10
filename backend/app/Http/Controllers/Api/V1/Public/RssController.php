<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\RssItem;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class RssController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $page = max(1, (int) $request->query('page', 1));
        $perPage = min(50, max(1, (int) $request->query('per_page', 10)));
        $source = $request->query('source');

        // AUD-43: source is user input — hash it so the cache key stays bounded.
        $sourceKey = $source ? substr(hash('sha256', $source), 0, 16) : 'all';
        $cacheKey = "rss:public:{$sourceKey}:page{$page}:per{$perPage}";

        $result = Cache::remember($cacheKey, 300, function () use ($page, $perPage, $source) {
            $query = RssItem::query()->public();

            if ($source) {
                $query->where('source_name', $source);
            }

            $total = $query->count();
            $lastPage = (int) ceil($total / $perPage);

            $items = $total > 0
                ? $query->skip(($page - 1) * $perPage)->take($perPage)->get()
                : collect();

            return [
                'data' => $items->map(fn (RssItem $item): array => [
                    'id' => $item->id,
                    'source_name' => $item->source_name,
                    'title' => $item->title,
                    'link_url' => $item->link_url,
                    'summary' => $item->summary,
                    'published_at' => $item->published_at?->toIso8601String(),
                ])->all(),
                'meta' => [
                    'total' => $total,
                    'per_page' => $perPage,
                    'current_page' => $page,
                    'last_page' => $lastPage,
                    'has_more' => $page < $lastPage,
                ],
            ];
        });

        return response()->json($result)->header('Cache-Control', 'public, max-age=300');
    }
}
