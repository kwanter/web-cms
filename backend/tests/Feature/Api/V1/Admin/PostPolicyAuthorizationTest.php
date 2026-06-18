<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Regression coverage for PostPolicy authorization on update/destroy.
 *
 * Background: PostController and PageController update/destroy did not
 * call authorize(), so any authenticated staff_humas could edit or
 * delete any post or page authored by another admin. PostPolicy now
 * blocks staff_humas from touching records they did not author.
 */
class PostPolicyAuthorizationTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_humas_cannot_update_another_authors_post(): void
    {
        $owner = User::factory()->create(['role' => 'admin_it']);
        $other = User::factory()->create(['role' => 'staff_humas']);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $owner->id,
        ]);

        $response = $this->actingAs($other, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'title' => 'Hijacked title',
            ]);

        $response->assertForbidden();

        // Post must be unchanged.
        $this->assertSame($owner->id, $post->fresh()->author_id);
        $this->assertNotSame('Hijacked title', $post->fresh()->title);
    }

    public function test_staff_humas_cannot_destroy_another_authors_post(): void
    {
        $owner = User::factory()->create(['role' => 'admin_it']);
        $other = User::factory()->create(['role' => 'staff_humas']);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $owner->id,
        ]);

        $response = $this->actingAs($other, 'sanctum')
            ->deleteJson("/api/v1/admin/posts/{$post->id}");

        $response->assertForbidden();
        $this->assertDatabaseHas('posts', ['id' => $post->id]);
    }

    public function test_staff_humas_can_update_their_own_post(): void
    {
        $author = User::factory()->create(['role' => 'staff_humas']);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $author->id,
            'slug' => 'own-post-'.$author->id,
        ]);

        $response = $this->actingAs($author, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'title' => 'Edited by author',
                'slug' => 'own-post-edited-'.$author->id,
            ]);

        $response->assertSuccessful();
        $this->assertSame('Edited by author', $post->fresh()->title);
    }

    public function test_staff_humas_cannot_update_another_authors_page(): void
    {
        $owner = User::factory()->create(['role' => 'admin_it']);
        $other = User::factory()->create(['role' => 'staff_humas']);

        $page = Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $owner->id,
        ]);

        $response = $this->actingAs($other, 'sanctum')
            ->putJson("/api/v1/admin/pages/{$page->id}", [
                'title' => 'Hijacked page',
            ]);

        $response->assertForbidden();
    }

    public function test_admin_it_can_update_any_post(): void
    {
        $owner = User::factory()->create(['role' => 'staff_humas']);
        $admin = User::factory()->create(['role' => 'admin_it']);

        $post = Post::factory()->create([
            'post_type' => 'post',
            'author_id' => $owner->id,
            'slug' => 'admin-edit-'.$owner->id,
        ]);

        $response = $this->actingAs($admin, 'sanctum')
            ->putJson("/api/v1/admin/posts/{$post->id}", [
                'title' => 'Admin override',
                'slug' => 'admin-edit-done-'.$owner->id,
            ]);

        $response->assertSuccessful();
        $this->assertSame('Admin override', $post->fresh()->title);
    }
}
