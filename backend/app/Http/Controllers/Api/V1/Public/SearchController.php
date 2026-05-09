<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\SearchRequest;
use App\Models\Application;
use App\Models\Post;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class SearchController extends Controller
{
    public function __invoke(SearchRequest $request): JsonResponse
    {
        $term = $request->validated('q');

        if ($term === '') {
            return response()->json([
                'query' => '',
                'results' => [],
            ]);
        }

        $useFulltext = in_array(DB::getDriverName(), ['mysql', 'mariadb']);

        $posts = Post::query()
            ->published()
            ->when(
                $useFulltext,
                function ($query) use ($term) {
                    try {
                        $query->whereRaw(
                            'MATCH(title, excerpt, content) AGAINST(? IN NATURAL LANGUAGE MODE)',
                            [$term]
                        );
                    } catch (QueryException) {
                        $query->where(function ($q) use ($term) {
                            $q->where('title', 'like', "%{$term}%")
                                ->orWhere('excerpt', 'like', "%{$term}%")
                                ->orWhere('content', 'like', "%{$term}%");
                        });
                    }
                },
                fn ($query) => $query->where(fn ($q) => $q
                    ->where('title', 'like', "%{$term}%")
                    ->orWhere('excerpt', 'like', "%{$term}%")
                    ->orWhere('content', 'like', "%{$term}%")
                ),
            )
            ->limit(10)
            ->get()
            ->map(fn (Post $post) => [
                'type' => $post->post_type === 'page' ? 'page' : ($post->type_category ?: 'post'),
                'title' => $post->title,
                'slug' => $post->slug,
                'excerpt' => $post->excerpt,
            ]);

        $applications = Application::query()
            ->active()
            ->when(
                $useFulltext,
                function ($query) use ($term) {
                    try {
                        $query->whereRaw(
                            'MATCH(name, description) AGAINST(? IN NATURAL LANGUAGE MODE)',
                            [$term]
                        );
                    } catch (QueryException) {
                        $query->where(function ($q) use ($term) {
                            $q->where('name', 'like', "%{$term}%")
                                ->orWhere('description', 'like', "%{$term}%");
                        });
                    }
                },
                fn ($query) => $query->where(fn ($q) => $q
                    ->where('name', 'like', "%{$term}%")
                    ->orWhere('description', 'like', "%{$term}%")
                ),
            )
            ->limit(5)
            ->get()
            ->map(fn (Application $application) => [
                'type' => 'application',
                'title' => $application->name,
                'slug' => $application->slug,
                'excerpt' => $application->description,
            ]);

        return response()->json([
            'query' => $term,
            'results' => $posts->concat($applications)->values(),
        ]);
    }
}
