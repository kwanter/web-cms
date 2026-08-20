<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Concerns\CachesPublicResponses;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\Public\SearchRequest;
use App\Models\Application;
use App\Models\Post;
use App\Support\LikePattern;
use Illuminate\Http\JsonResponse;

class SearchController extends Controller
{
    use CachesPublicResponses;

    public function __invoke(SearchRequest $request): JsonResponse
    {
        $term = $request->validated('q');

        if ($term === '') {
            return response()->json($this->payload('', []));
        }

        $data = $this->cachePublicly('search', function () use ($term) {
            $likeTerm = LikePattern::contains($term);

            $posts = Post::query()
                ->published()
                ->where(fn ($q) => $q
                    ->where('title', 'like', $likeTerm)
                    ->orWhere('excerpt', 'like', $likeTerm)
                    ->orWhere('content', 'like', $likeTerm)
                )
                ->limit(10)
                ->get();

            $applications = Application::query()
                ->active()
                ->where(fn ($q) => $q
                    ->where('name', 'like', $likeTerm)
                    ->orWhere('description', 'like', $likeTerm)
                )
                ->limit(5)
                ->get();

            $posts = $posts->map(fn (Post $post) => [
                'type' => $post->post_type === 'page' ? 'page' : ($post->type_category ?: 'post'),
                'title' => $post->title,
                'slug' => $post->slug,
                'excerpt' => $post->excerpt,
            ]);

            $applications = $applications->map(fn (Application $application) => [
                'type' => 'application',
                'title' => $application->name,
                'slug' => $application->slug,
                'excerpt' => $application->description,
            ]);

            return $this->payload($term, $posts->concat($applications)->values()->all());
        }, ['q' => $term]);

        /** @var array{query: string, results: array<int, array{type: string, title: string, slug: string, excerpt: ?string}>} $data */
        return response()->json($data);
    }

    /**
     * @param  array<int, array{type: string, title: string, slug: string, excerpt: ?string}>  $results
     * @return array{query: string, results: array<int, array{type: string, title: string, slug: string, excerpt: ?string}>}
     */
    private function payload(string $query, array $results): array
    {
        return [
            'query' => $query,
            'results' => $results,
        ];
    }
}
