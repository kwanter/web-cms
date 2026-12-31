<?php

namespace Tests\Feature;

use App\Jobs\ImportWordPressMedia;
use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\Post;
use App\Models\User;
use Illuminate\Foundation\Http\Middleware\ValidateCsrfToken;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class WordPressRestImportApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->withoutMiddleware(ValidateCsrfToken::class);
    }

    // ── Auth ──────────────────────────────────────────────────────

    public function test_staff_humas_cannot_access_status(): void
    {
        $user = User::factory()->staff()->create();

        $this->actingAs($user)
            ->getJson('/api/v1/admin/wordpress-import/status')
            ->assertForbidden();
    }

    public function test_admin_it_can_access_status(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->getJson('/api/v1/admin/wordpress-import/status')
            ->assertOk()
            ->assertJsonStructure(['default_base_url', 'latest', 'data']);
    }

    public function test_routes_404_when_gate_disabled(): void
    {
        config(['services.wordpress.import_enabled' => false]);

        $this->actingAs(User::factory()->admin()->create())
            ->getJson('/api/v1/admin/wordpress-import/status')
            ->assertNotFound();
    }

    // ── Status ────────────────────────────────────────────────────

    public function test_status_returns_latest_run_and_history(): void
    {
        $user = User::factory()->admin()->create();
        $latest = ImportRun::create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://1.1.1.1',
            'status' => 'success',
            'imported_count' => 5,
            'skipped_count' => 0,
            'failed_count' => 0,
            'started_at' => now(),
            'finished_at' => now(),
        ]);
        ImportRun::create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://1.1.1.1',
            'status' => 'success',
            'imported_count' => 2,
            'skipped_count' => 0,
            'failed_count' => 0,
            'started_at' => now()->subDay(),
            'finished_at' => now()->subDay(),
        ]);

        $response = $this->actingAs($user, 'sanctum')
            ->getJson('/api/v1/admin/wordpress-import/status');

        $response->assertOk()
            ->assertJsonPath('latest.id', $latest->id)
            ->assertJsonCount(2, 'data');
    }

    // ── Analyze ───────────────────────────────────────────────────

    public function test_analyze_validates_base_url(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/analyze', ['base_url' => 'not-a-url'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['base_url']);
    }

    public function test_analyze_rejects_internal_base_url(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/analyze', ['base_url' => 'http://127.0.0.1'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['base_url']);
    }

    public function test_import_rejects_internal_base_url(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import', [
                'base_url' => 'http://192.168.1.10',
                'limit' => 1,
                'no_media' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['base_url']);
    }

    public function test_analyze_returns_wp_data(): void
    {
        $user = User::factory()->admin()->create();

        Http::fake([
            '1.1.1.1/wp-json/wp/v2/categories*' => Http::response([
                ['id' => 1, 'slug' => 'berita', 'name' => 'Berita', 'count' => 10],
            ], 200, ['X-WP-Total' => '1']),
            '1.1.1.1/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0']),
            '1.1.1.1/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0']),
            '1.1.1.1/wp-json/wp/v2/posts*' => Http::response([
                ['id' => 1, 'slug' => 'hello', 'title' => ['rendered' => 'Hello'], 'content' => ['rendered' => ''], 'excerpt' => ['rendered' => '']],
            ], 200, ['X-WP-Total' => '42', 'X-WP-TotalPages' => '5']),
            '1.1.1.1/wp-json/wp/v2/media*' => Http::response([], 200, ['X-WP-Total' => '100']),
        ]);

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/analyze', ['base_url' => 'https://1.1.1.1'])
            ->assertOk()
            ->assertJsonPath('base_url', 'https://1.1.1.1')
            ->assertJsonPath('posts_count', 42)
            ->assertJsonPath('media_count', 100)
            ->assertJsonStructure(['categories', 'sample_posts', 'warnings']);
    }

    // ── Dry-run ───────────────────────────────────────────────────

    public function test_dry_run_creates_import_run_but_no_posts(): void
    {
        $user = User::factory()->admin()->create();

        Http::fake([
            '1.1.1.1/wp-json/wp/v2/categories*' => Http::response([], 200, ['X-WP-Total' => '0']),
            '1.1.1.1/wp-json/wp/v2/tags*' => Http::response([], 200, ['X-WP-Total' => '0']),
            '1.1.1.1/wp-json/wp/v2/pages*' => Http::response([], 200, ['X-WP-Total' => '0']),
            '1.1.1.1/wp-json/wp/v2/posts*' => Http::response([
                [
                    'id' => 1,
                    'date' => '2026-05-10T09:00:00',
                    'slug' => 'test-post',
                    'status' => 'publish',
                    'title' => ['rendered' => 'Test Post'],
                    'content' => ['rendered' => '<p>Content</p>'],
                    'excerpt' => ['rendered' => ''],
                    'categories' => [],
                    'featured_media' => 0,
                ],
            ], 200, ['X-WP-Total' => '1', 'X-WP-TotalPages' => '1']),
        ]);

        $postCountBefore = Post::query()->count();
        $mappingCountBefore = ImportMapping::query()->count();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/dry-run', [
                'base_url' => 'https://1.1.1.1',
                'limit' => 1,
            ])
            ->assertOk()
            ->assertJsonStructure(['data' => ['id', 'status', 'imported_count']]);

        $this->assertSame(1, ImportRun::query()->count());
        $this->assertSame($postCountBefore, Post::query()->count());
        $this->assertSame($mappingCountBefore, ImportMapping::query()->count());
    }

    // ── Import ────────────────────────────────────────────────────

    public function test_import_requires_limit(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import', [
                'base_url' => 'https://1.1.1.1',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['limit']);
    }

    public function test_import_rejects_limit_above_20(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import', [
                'base_url' => 'https://1.1.1.1',
                'limit' => 21,
                'no_media' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['limit']);
    }

    public function test_sync_import_requires_no_media_until_queue_is_available(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import', [
                'base_url' => 'https://1.1.1.1',
                'limit' => 1,
                'no_media' => false,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['no_media']);
    }

    public function test_import_accepts_limit_20(): void
    {
        $user = User::factory()->admin()->create();

        Http::fake([
            '1.1.1.1/wp-json/wp/v2/categories*' => Http::response([], 200),
            '1.1.1.1/wp-json/wp/v2/tags*' => Http::response([], 200),
            '1.1.1.1/wp-json/wp/v2/pages*' => Http::response([], 200),
            '1.1.1.1/wp-json/wp/v2/posts*' => Http::response([], 200, ['X-WP-Total' => '0', 'X-WP-TotalPages' => '0']),
        ]);

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import', [
                'base_url' => 'https://1.1.1.1',
                'limit' => 20,
                'no_media' => true,
            ])
            ->assertOk();
    }

    // ── Show ──────────────────────────────────────────────────────

    public function test_show_returns_wordpress_rest_run(): void
    {
        $user = User::factory()->admin()->create();
        $run = ImportRun::create([
            'source_type' => 'wordpress-rest',
            'source_path' => 'https://1.1.1.1',
            'status' => 'success',
            'imported_count' => 3,
            'skipped_count' => 0,
            'failed_count' => 0,
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        $this->actingAs($user)
            ->getJson("/api/v1/admin/wordpress-import/runs/{$run->id}")
            ->assertOk()
            ->assertJsonPath('data.id', $run->id)
            ->assertJsonPath('data.source_type', 'wordpress-rest')
            ->assertJsonPath('mapping_count', 0);
    }

    public function test_show_rejects_non_wordpress_rest_run(): void
    {
        $user = User::factory()->admin()->create();
        $run = ImportRun::create([
            'source_type' => 'rss',
            'source_path' => 'https://1.1.1.1/feed',
            'status' => 'success',
            'imported_count' => 0,
            'skipped_count' => 0,
            'failed_count' => 0,
            'started_at' => now(),
            'finished_at' => now(),
        ]);

        $this->actingAs($user)
            ->getJson("/api/v1/admin/wordpress-import/runs/{$run->id}")
            ->assertNotFound();
    }

    // ── Import Media (Queue) ──────────────────────────────────

    public function test_import_media_dispatches_job(): void
    {
        Bus::fake();

        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
            ])
            ->assertAccepted()
            ->assertJsonPath('queue', 'imports')
            ->assertJsonPath('page', 1)
            ->assertJsonPath('only_type', 'post')
            ->assertJsonPath('with_pages', false);

        Bus::assertDispatched(ImportWordPressMedia::class, function (ImportWordPressMedia $job): bool {
            return $job->baseUrl === 'https://1.1.1.1'
                && $job->page === 1
                && $job->limit === null
                && $job->force === false
                && $job->onlyType === 'post'
                && $job->withPages === false;
        });
    }

    public function test_import_media_passes_page_limit_force_with_posts_only_scope(): void
    {
        Bus::fake();

        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
                'page' => 3,
                'limit' => 25,
                'force' => true,
                'only_type' => 'post',
            ])
            ->assertAccepted()
            ->assertJsonPath('page', 3)
            ->assertJsonPath('limit', 25)
            ->assertJsonPath('force', true)
            ->assertJsonPath('only_type', 'post')
            ->assertJsonPath('with_pages', false);

        Bus::assertDispatched(ImportWordPressMedia::class, function (ImportWordPressMedia $job): bool {
            return $job->baseUrl === 'https://1.1.1.1'
                && $job->page === 3
                && $job->limit === 25
                && $job->force === true
                && $job->onlyType === 'post'
                && $job->withPages === false;
        });
    }

    public function test_import_media_rejects_invalid_only_type(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
                'only_type' => 'attachment',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['only_type']);
    }

    public function test_import_media_rejects_page_only_type(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
                'only_type' => 'page',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['only_type']);
    }

    public function test_import_media_rejects_with_pages_true(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
                'with_pages' => true,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['with_pages']);
    }

    public function test_import_media_rejects_invalid_page(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
                'page' => 0,
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['page']);
    }

    public function test_import_media_validates_base_url(): void
    {
        $user = User::factory()->admin()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'not-a-url',
            ])
            ->assertStatus(422);
    }

    public function test_staff_cannot_dispatch_media_import(): void
    {
        $user = User::factory()->staff()->create();

        $this->actingAs($user)
            ->postJson('/api/v1/admin/wordpress-import/import-media', [
                'base_url' => 'https://1.1.1.1',
            ])
            ->assertForbidden();
    }
}
