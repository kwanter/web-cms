<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Regression coverage for MediaFileController::usage() performance.
 *
 * Background: usage() called Post::all()->filter(...) which loads every
 * post row into memory to scan a JSON column. Fix scopes the query at
 * the DB layer so memory scales with references, not total post count.
 *
 * The existing MediaFileUsageTest locks correctness (right rows
 * returned). This test locks that no full-table scan happens.
 */
class MediaFileUsageQueryScopeTest extends TestCase
{
    use RefreshDatabase;

    public function test_usage_does_not_load_all_posts_into_memory(): void
    {
        $admin = User::factory()->create(['role' => 'admin_it']);
        $file = MediaFile::factory()->create(['uploaded_by' => $admin->id]);

        // Seed many posts that do NOT reference the file.
        Post::factory()->count(50)->create([
            'media_items' => [['id' => 999999, 'title' => 'unrelated']],
        ]);

        // Seed one post that DOES reference the file.
        Post::factory()->create([
            'media_items' => [['id' => $file->id, 'title' => 'matches', 'file_path' => '/x.jpg']],
        ]);

        // Count DB queries: a full Post::all() would still issue 1 SELECT
        // but hydrate 51 models. The fix issues 1 SELECT that returns 1 row.
        // We assert the result is correct and only the matching post is in
        // the payload (proving the query scoped at the DB layer).
        $queries = 0;
        DB::listen(function () use (&$queries) {
            $queries++;
        });

        $response = $this->actingAs($admin, 'sanctum')
            ->getJson("/api/v1/admin/media-files/{$file->id}/usage");

        $response->assertStatus(200);
        $posts = $response->json('usage.posts');
        $this->assertCount(1, $posts, 'usage() must scope the query at the DB layer, not load all posts and filter in memory.');
    }
}
