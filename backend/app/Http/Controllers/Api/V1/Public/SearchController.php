<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\SearchRequest;
use App\Models\Application;
use App\Models\Post;
use App\Support\LikePattern;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class SearchController extends Controller
{
    use CachesPublicResponses;

    public function __invoke(SearchRequest $request): JsonResponse
    {
        $term = $request->validated('q');

        if ($term === '') {
            return response()->json([
                'query' => '',
                'results' => [],
            ]);
        }

        $data = $this->cachePublicly('search', function () use ($term) {
            $useFulltext = in_array(DB::getDriverName(), ['mysql', 'mariadb']);
            $likeTerm = LikePattern::contains($term);

            $posts = Post::query()
                ->published()
                ->when(
                    $useFulltext,
                    function ($query) use ($term, $likeTerm) {
                        try {
                            $query->whereRaw(
                                'MATCH(title, excerpt, content) AGAINST(? IN NATURAL LANGUAGE MODE)',
                                [$term]
                            );
                        } catch (QueryException) {
                            $query->where(function ($q) use ($likeTerm) {
                                $q->where('title', 'like', $likeTerm)
                                    ->orWhere('excerpt', 'like', $likeTerm)
                                    ->orWhere('content', 'like', $likeTerm);
                            });
                        }
                    },
                    fn ($query) => $query->where(fn ($q) => $q
                        ->where('title', 'like', $likeTerm)
                        ->orWhere('excerpt', 'like', $likeTerm)
                        ->orWhere('content', 'like', $likeTerm)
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
                    function ($query) use ($term, $likeTerm) {
                        try {
                            $query->whereRaw(
                                'MATCH(name, description) AGAINST(? IN NATURAL LANGUAGE MODE)',
                                [$term]
                            );
                        } catch (QueryException) {
                            $query->where(function ($q) use ($likeTerm) {
                                $q->where('name', 'like', $likeTerm)
                                    ->orWhere('description', 'like', $likeTerm);
                            });
                        }
                    },
                    fn ($query) => $query->where(fn ($q) => $q
                        ->where('name', 'like', $likeTerm)
                        ->orWhere('description', 'like', $likeTerm)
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

            return [
                'query' => $term,
                'results' => $posts->concat($applications)->values(),
            ];
        }, ['q' => $term]);

        return response()->json($data);
    }
}
