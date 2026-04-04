<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Application;
use App\Models\GalleryItem;
use App\Models\Post;
use Illuminate\Http\JsonResponse;

class DashboardController extends Controller
{
    public function stats(): JsonResponse
    {
        $posts = Post::query()
            ->where('post_type', 'post');

        $pages = Post::query()
            ->where('post_type', 'page');

        return response()->json([
            'posts_count' => (clone $posts)->count(),
            'posts_draft' => (clone $posts)->where('status', 'draft')->count(),
            'posts_published' => (clone $posts)->where('status', 'published')->count(),
            'posts_scheduled' => (clone $posts)->where('status', 'scheduled')->count(),
            'pages_count' => (clone $pages)->count(),
            'gallery_count' => GalleryItem::query()->count(),
            'applications_count' => Application::query()->count(),
            'recent_posts' => Post::query()
                ->where('post_type', 'post')
                ->where('status', 'published')
                ->latest('published_at')
                ->limit(5)
                ->get(['id', 'title', 'slug', 'status', 'published_at']),
        ]);
    }
}
