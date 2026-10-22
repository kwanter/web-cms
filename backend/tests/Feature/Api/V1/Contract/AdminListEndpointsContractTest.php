<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Application;
use App\Models\AuditLog;
use App\Models\Collection;
use App\Models\PersonnelProfile;
use App\Models\Post;
use App\Models\RssItem;
use App\Models\Survey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Pins the paginated admin list wire shape for endpoints previously
 * uncovered by contract tests: pages, surveys, users, audit-logs, rss-feeds,
 * applications, collections. Every paginated admin list must emit
 * {data, links, meta} and data items through an Admin Resource.
 *
 * If any assertion fails the API contract changed — update BOTH sides.
 */
class AdminListEndpointsContractTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->admin = User::factory()->create(['role' => 'admin_it']);

        Post::factory()->create([
            'post_type' => 'page',
            'author_id' => $this->admin->id,
        ]);
        Survey::factory()->create();
        Application::factory()->create();
        Collection::factory()->create(['created_by' => $this->admin->id]);
        RssItem::factory()->create();
        AuditLog::create([
            'user_id' => $this->admin->id,
            'action_type' => 'update',
            'module' => 'posts',
            'record_type' => 'post',
            'record_id' => 1,
        ]);

        $this->actingAs($this->admin, 'sanctum');
    }

    public function test_pages_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/pages')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            [
                'author', 'author_id', 'content', 'created_at', 'deleted_at', 'excerpt',
                'featured_image_disk', 'featured_image_path', 'id', 'is_featured',
                'pdf_viewer_enabled', 'post_type', 'published_at', 'seo_description', 'seo_title', 'slug',
                'status', 'sync_to_gallery', 'title', 'type_category', 'updated_at',
                'video_url',
            ],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_surveys_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/surveys')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            ['created_at', 'edu_d1', 'edu_d2', 'edu_d3', 'edu_d4', 'edu_s1', 'edu_s2', 'edu_s3', 'edu_sd', 'edu_sma_smk', 'edu_smp', 'edu_tidak_sekolah', 'id', 'link_detail', 'max_score', 'period', 'respondents_female', 'respondents_male', 'respondents_total', 'score', 'summary', 'survey_type', 'updated_at'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_users_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/users')->assertOk()->json();

        $this->assertEnvelope($payload);
        // Envelope must be byte-identical to the shared trait (meta.links + meta.path).
        $this->assertArrayHasKey('links', $payload['meta']);
        $this->assertArrayHasKey('path', $payload['meta']);

        $item = collect($payload['data'])->firstWhere('id', $this->admin->id);
        $this->assertNotNull($item);
        $this->assertSame(
            ['created_at', 'id', 'is_active', 'last_login_at', 'name', 'nip', 'role', 'updated_at'],
            $this->sortedKeys($item),
        );
    }

    public function test_audit_logs_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/audit-logs')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            ['action_type', 'changes_json', 'created_at', 'id', 'ip_address', 'module',
                'record_id', 'record_type', 'updated_at', 'user', 'user_agent', 'user_id', 'user_name'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_rss_feeds_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/rss-feeds')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            ['created_at', 'id', 'link_url', 'published_at', 'source_name', 'summary', 'title'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_applications_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/applications')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            ['banner_path', 'category', 'created_at', 'description', 'disk', 'icon_path',
                'id', 'is_active', 'location', 'name', 'slug', 'sort_order', 'updated_at', 'url_link'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_collections_index_wire_shape(): void
    {
        $payload = $this->getJson('/api/v1/admin/collections')->assertOk()->json();

        $this->assertEnvelope($payload);

        $this->assertSame(
            ['created_at', 'creator', 'description', 'id', 'media_count', 'name', 'slug', 'updated_at'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_personnel_profiles_index_wire_shape(): void
    {
        (new PersonnelProfile)->forceFill([
            'category' => 'role_model',
            'name' => 'Role Model Contract',
            'position' => 'Panitera',
            'period' => '2026',
            'photo_path' => 'personnel-profiles/role-model.jpg',
            'sort_order' => 0,
            'is_active' => false,
        ])->save();

        $payload = $this->getJson('/api/v1/admin/personnel-profiles')->assertOk()->json();

        $this->assertEnvelope($payload);
        $this->assertSame(
            ['category', 'created_at', 'id', 'is_active', 'name', 'period', 'photo_url', 'position', 'sort_order', 'updated_at'],
            $this->sortedKeys($payload['data'][0]),
        );
    }

    public function test_collection_store_wire_shape(): void
    {
        $payload = $this->postJson('/api/v1/admin/collections', [
            'name' => 'Wire Shape Collection',
        ])->assertCreated()->json();

        $this->assertSame(
            ['created_at', 'creator', 'description', 'id', 'media_count', 'name', 'slug', 'updated_at'],
            $this->sortedKeys($payload['data']),
        );
        $this->assertSame(
            ['created_at', 'id', 'is_active', 'last_login_at', 'name', 'nip', 'role', 'updated_at'],
            $this->sortedKeys($payload['data']['creator']),
        );
        $this->assertIsInt($payload['data']['media_count']);
    }

    public function test_collection_show_wire_shape(): void
    {
        $collection = Collection::factory()->create(['created_by' => $this->admin->id]);

        $payload = $this->getJson("/api/v1/admin/collections/{$collection->id}")->assertOk()->json();

        $this->assertSame(
            ['created_at', 'creator', 'description', 'id', 'media_count', 'name', 'slug', 'updated_at'],
            $this->sortedKeys($payload['data']),
        );
        $this->assertSame(
            ['created_at', 'id', 'is_active', 'last_login_at', 'name', 'nip', 'role', 'updated_at'],
            $this->sortedKeys($payload['data']['creator']),
        );
        $this->assertIsInt($payload['data']['media_count']);
    }

    public function test_collection_update_wire_shape(): void
    {
        $collection = Collection::factory()->create(['created_by' => $this->admin->id]);

        $payload = $this->patchJson("/api/v1/admin/collections/{$collection->id}", [
            'name' => 'Renamed Collection',
        ])->assertOk()->json();

        $this->assertSame(
            ['created_at', 'creator', 'description', 'id', 'media_count', 'name', 'slug', 'updated_at'],
            $this->sortedKeys($payload['data']),
        );
        $this->assertSame(
            ['created_at', 'id', 'is_active', 'last_login_at', 'name', 'nip', 'role', 'updated_at'],
            $this->sortedKeys($payload['data']['creator']),
        );
        $this->assertSame('Renamed Collection', $payload['data']['name']);
        $this->assertIsInt($payload['data']['media_count']);
    }

    /** @param  array<string, mixed>  $payload */
    private function assertEnvelope(array $payload): void
    {
        $this->assertArrayHasKey('data', $payload);
        $this->assertArrayHasKey('links', $payload);
        $this->assertArrayHasKey('meta', $payload);
        $this->assertNotEmpty($payload['data']);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }
}
