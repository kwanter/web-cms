<?php

namespace App\Http\Controllers\Api\V1\Public;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\Post;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SearchController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $term = trim((string) $request->string('q')->value());

        if ($term === '') {
            return response()->json([
                'query' => '',
                'results' => [],
            ]);
        }

        $posts = Post::query()
            ->published()
            ->where(function ($query) use ($term): void {
                $query
                    ->where('title', 'like', "%{$term}%")
                    ->orWhere('excerpt', 'like', "%{$term}%")
                    ->orWhere('content', 'like', "%{$term}%");
            })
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
            ->where(function ($query) use ($term): void {
                $query
                    ->where('name', 'like', "%{$term}%")
                    ->orWhere('description', 'like', "%{$term}%");
            })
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
