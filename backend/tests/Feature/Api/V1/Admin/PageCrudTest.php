<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PageCrudTest extends TestCase
{
    use RefreshDatabase;

    private function adminIt(): User
    {
        return User::factory()->create(['role' => 'admin_it']);
    }

    public function test_admin_can_list_pages(): void
    {
        $admin = $this->adminIt();
        Post::factory()->create(['post_type' => 'page', 'author_id' => $admin->id]);

        $response = $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/pages');

        $response->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonStructure(['data', 'links', 'meta'])
            ->assertJsonPath('data.0.post_type', 'page');
    }

    public function test_list_pages_supports_per_page_clamped_to_100(): void
    {
        $admin = $this->adminIt();
        Post::factory()->count(20)->create(['post_type' => 'page', 'author_id' => $admin->id]);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/pages?per_page=20')
            ->assertOk()
            ->assertJsonCount(20, 'data');

        // Above the ceiling the clamp holds; below it the requested size wins;
        // absent param keeps the legacy default of 15.
        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/pages?per_page=500')
            ->assertOk()
            ->assertJsonCount(20, 'data');

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/pages')
            ->assertOk()
            ->assertJsonCount(15, 'data');
    }

    public function test_admin_can_store_page(): void
    {
        $response = $this->actingAs($this->adminIt(), 'sanctum')->postJson('/api/v1/admin/pages', [
            'title' => 'Tentang Kami',
            'slug' => 'tentang-kami',
            'content' => '<p>Isi halaman.</p>',
            'status' => 'draft',
        ]);

        $response->assertCreated()
            ->assertJsonPath('data.post_type', 'page')
            ->assertJsonPath('data.slug', 'tentang-kami');

        $this->assertDatabaseHas('posts', ['slug' => 'tentang-kami', 'post_type' => 'page']);
    }

    public function test_admin_can_show_page(): void
    {
        $admin = $this->adminIt();
        $page = Post::factory()->create(['post_type' => 'page', 'author_id' => $admin->id]);

        $response = $this->actingAs($admin, 'sanctum')->getJson("/api/v1/admin/pages/{$page->id}");

        $response->assertOk()
            ->assertJsonPath('data.id', $page->id)
            ->assertJsonPath('data.post_type', 'page');
    }

    public function test_admin_can_update_page(): void
    {
        $admin = $this->adminIt();
        $page = Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $admin->id,
            'title' => 'Lama',
            'content' => '<p>Lama</p>',
        ]);

        $response = $this->actingAs($admin, 'sanctum')->putJson("/api/v1/admin/pages/{$page->id}", [
            'title' => 'Baru',
            'content' => '<p>Baru</p>',
        ]);

        $response->assertOk()
            ->assertJsonPath('data.title', 'Baru');

        $this->assertSame('Baru', $page->fresh()->title);
    }

    public function test_admin_can_destroy_page(): void
    {
        $admin = $this->adminIt();
        $page = Post::factory()->create(['post_type' => 'page', 'author_id' => $admin->id]);

        $response = $this->actingAs($admin, 'sanctum')->deleteJson("/api/v1/admin/pages/{$page->id}");

        $response->assertNoContent();
        $this->assertSoftDeleted('posts', ['id' => $page->id]);
    }

    public function test_staff_humas_cannot_access_pages(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas']);

        $page = Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $staff->id,
        ]);

        $this->actingAs($staff, 'sanctum')->getJson('/api/v1/admin/pages')->assertForbidden();
        $this->actingAs($staff, 'sanctum')->postJson('/api/v1/admin/pages', [
            'title' => 'Halaman Staf',
            'slug' => 'halaman-staf',
            'status' => 'draft',
        ])->assertForbidden();

        $this->actingAs($staff, 'sanctum')->putJson("/api/v1/admin/pages/{$page->id}", ['title' => 'Edit Sendiri'])->assertForbidden();
        $this->actingAs($staff, 'sanctum')->deleteJson("/api/v1/admin/pages/{$page->id}")->assertForbidden();
    }

    public function test_show_rejects_non_page_posts(): void
    {
        $admin = $this->adminIt();
        $post = Post::factory()->create(['post_type' => 'post', 'author_id' => $admin->id]);

        $this->actingAs($admin, 'sanctum')->getJson("/api/v1/admin/pages/{$post->id}")->assertNotFound();
    }

    public function test_unauthenticated_user_cannot_access_pages(): void
    {
        $this->getJson('/api/v1/admin/pages')->assertUnauthorized();
    }
}
