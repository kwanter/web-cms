<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AdminPostTrashTest extends TestCase
{
    use RefreshDatabase;

    public function test_destroy_soft_deletes_and_hides_from_default_index(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);

        $post = Post::query()->create([
            'title' => 'Berita Dihapus',
            'slug' => 'berita-dihapus',
            'author_id' => $actor->id,
            'content' => '<p>Isi.</p>',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
        ]);

        $this->actingAs($actor, 'sanctum')
            ->deleteJson("/api/v1/admin/posts/{$post->id}")
            ->assertNoContent();

        // Soft deleted: the row survives, stamped with deleted_at.
        $this->assertDatabaseHas('posts', ['id' => $post->id]);
        $this->assertSoftDeleted('posts', ['id' => $post->id]);

        $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/admin/posts')
            ->assertOk()
            ->assertJsonMissing(['slug' => 'berita-dihapus']);

        $trashed = $this->actingAs($actor, 'sanctum')
            ->getJson('/api/v1/admin/posts?trashed=1')
            ->assertOk();

        $this->assertSame('berita-dihapus', $trashed->json('data.0.slug'));
        $this->assertNotNull($trashed->json('data.0.deleted_at'));
    }

    public function test_admin_it_can_restore_a_trashed_post(): void
    {
        $actor = User::factory()->create(['role' => 'admin_it']);

        $post = Post::query()->create([
            'title' => 'Halaman Dihapus',
            'slug' => 'halaman-dihapus',
            'author_id' => $actor->id,
            'post_type' => 'page',
            'status' => 'draft',
        ]);
        $post->delete();

        $this->actingAs($actor, 'sanctum')
            ->postJson("/api/v1/admin/pages/{$post->id}/restore")
            ->assertOk()
            ->assertJsonPath('data.slug', 'halaman-dihapus');

        $this->assertDatabaseHas('posts', [
            'id' => $post->id,
            'deleted_at' => null,
        ]);
    }

    public function test_staff_cannot_restore(): void
    {
        $author = User::factory()->create(['role' => 'staff_humas']);

        $post = Post::query()->create([
            'title' => 'Berita Staff',
            'slug' => 'berita-staff',
            'author_id' => $author->id,
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);
        $post->delete();

        $this->actingAs($author, 'sanctum')
            ->postJson("/api/v1/admin/posts/{$post->id}/restore")
            ->assertForbidden();
    }
}
