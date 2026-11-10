<?php

namespace Tests\Feature\Api\V1\Contract;

use App\Models\Application;
use App\Models\CaseStatistic;
use App\Models\GalleryItem;
use App\Models\MediaFile;
use App\Models\Menu;
use App\Models\PersonnelProfile;
use App\Models\Post;
use App\Models\PostMedia;
use App\Models\RssItem;
use App\Models\SippSchedule;
use App\Models\Survey;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Snapshot-test the wire shape for every public API endpoint.
 *
 * Uses assertJsonStructure() — asserts key existence, NOT values. Survives
 * filter/data changes but catches schema regressions.
 *
 * Task 4b (Public API Resources) must NOT change these shapes.
 * The frontend mappers (cms-mappers.ts) are the implicit contract.
 */
class PublicWireShapeSnapshotTest extends TestCase
{
    use RefreshDatabase;

    private User $author;

    private Post $post;

    private Post $page;

    private Application $application;

    private GalleryItem $galleryItem;

    private CaseStatistic $caseStatistic;

    private Survey $survey;

    private SippSchedule $sippSchedule;

    private RssItem $rssItem;

    protected function setUp(): void
    {
        parent::setUp();

        $this->author = User::factory()->create(['name' => 'Penulis Berita']);

        // Post (published, type=post)
        $this->post = Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'author_id' => $this->author->id,
            'type_category' => 'berita',
            'sync_to_gallery' => false,
            'is_featured' => false,
        ]);
        PostMedia::create([
            'post_id' => $this->post->id,
            'media_type' => 'image',
            'file_path' => 'posts/hero.jpg',
            'original_name' => 'hero.jpg',
            'title' => 'Hero',
            'disk' => 'public',
            'mime_type' => 'image/jpeg',
            'size' => 1024,
            'sync_to_gallery' => false,
            'sort_order' => 0,
        ]);

        // Related post (same category — for /posts/{slug} related[] check)
        Post::factory()->create([
            'post_type' => 'post',
            'status' => 'published',
            'published_at' => now()->subDays(2),
            'author_id' => $this->author->id,
            'type_category' => 'berita',
            'sync_to_gallery' => false,
            'is_featured' => false,
        ]);

        // Page (published, type=page)
        $this->page = Post::factory()->create([
            'post_type' => 'page',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'author_id' => $this->author->id,
            'type_category' => 'maklumat',
            'sync_to_gallery' => false,
            'is_featured' => false,
        ]);

        // Application — name shares token with the post title so search matches both
        $this->application = Application::factory()->create([
            'name' => $this->post->title.' Layanan',
            'description' => 'Layanan terpadu',
        ]);

        // Gallery item (active, published)
        $this->galleryItem = GalleryItem::factory()->create([
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);

        // Case statistic
        $this->caseStatistic = CaseStatistic::factory()->create();

        // Survey (enum: skm | ipk | spkp — factory randoms may produce invalid values)
        $this->survey = Survey::factory()->create(['survey_type' => 'skm']);

        // SIPP schedule (in window: today .. today+14d)
        $this->sippSchedule = SippSchedule::create([
            'external_id' => 'TEST-ABC-001',
            'hearing_date' => now()->addDay()->toDateString(),
            'hearing_time' => '09:00',
            'case_number' => '1/Pdt.G/2026/PN TGT',
            'agenda' => 'Pembacaan gugatan',
            'courtroom' => 'Ruang Sidang 1',
            'parties_summary' => 'Penggugat vs Tergugat',
            'source_url' => 'https://sipp.pn-tanahgrogot.go.id',
            'raw_payload' => null,
            'is_active' => true,
        ]);

        // RSS item — only needed columns (controller maps explicitly)
        $this->rssItem = RssItem::create([
            'source_name' => 'Mahkamah Agung',
            'source_url' => 'https://www.mahkamahagung.go.id/rss',
            'guid' => 'urn:test:rss-item-1',
            'title' => 'Test RSS Item',
            'link_url' => 'https://example.com/item-1',
            'summary' => 'Summary text',
            'published_at' => now()->subHour(),
            'is_active' => true,
        ]);

        // Menu: header + footer, with one child on the header
        Menu::factory()->create([
            'menu_location' => 'header',
            'is_active' => true,
            'parent_id' => null,
        ]);
        $headerParent = Menu::factory()->create([
            'menu_location' => 'header',
            'is_active' => true,
            'parent_id' => null,
            'label' => 'Tentang',
        ]);
        Menu::factory()->create([
            'menu_location' => 'header',
            'is_active' => true,
            'parent_id' => $headerParent->id,
        ]);
        Menu::factory()->create([
            'menu_location' => 'footer',
            'is_active' => true,
            'parent_id' => null,
        ]);
    }

    // ---------------------------------------------------------------
    // helpers
    // ---------------------------------------------------------------

    /**
     * Runtime (legacy) signature: timestamp.GET./path.sha256(empty body),
     * HMAC-SHA256 with the configured shared secret.
     */
    private function signedGetJson(string $uri): TestResponse
    {
        $secret = (string) config('app.api_shared_secret');
        $timestamp = (string) time();
        $path = '/'.ltrim((string) parse_url($uri, PHP_URL_PATH), '/');
        $stringToSign = implode('.', [$timestamp, 'GET', $path, hash('sha256', '')]);
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->withHeaders([
            'X-API-Timestamp' => $timestamp,
            'X-API-Signature' => $signature,
        ])->get($uri);
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }

    // ---------------------------------------------------------------
    // snapshot scenarios
    // ---------------------------------------------------------------

    public function test_post_index_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts');
        $response->assertOk();

        // Paginated envelope shape
        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'id', 'title', 'slug', 'content', 'excerpt',
                    'featured_image_path', 'post_type', 'status',
                    'type_category', 'published_at', 'created_at', 'updated_at',
                    'deleted_at', 'pdf_viewer_enabled', 'video_url', 'author_id', 'seo_title', 'seo_description',
                    'media' => [
                        '*' => [
                            'media_type', 'file_path', 'title', 'mime_type',
                            'caption', 'alt_text', 'embed_url',
                        ],
                    ],
                    'author' => [
                        'id', 'name', 'is_active', 'nip', 'role',
                        'last_login_at', 'created_at', 'updated_at',
                    ],
                ],
            ],
            'current_page',
            'per_page',
            'total',
            'from',
            'to',
            'last_page',
        ]);

        // Two published posts — the primary + the "related" seed
        $this->assertCount(2, $response->json('data'));
        $this->assertEquals(1, $response->json('current_page'));
        // TICKET-01: trimmed public media shape — internal columns absent.
        $this->assertSame(
            ['alt_text', 'caption', 'embed_url', 'file_path', 'media_type', 'mime_type', 'title'],
            $this->sortedKeys($response->json('data.0.media.0')),
        );
    }

    public function test_post_show_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts/'.$this->post->slug);
        $response->assertOk();

        $response->assertJsonStructure([
            'post' => [
                'id', 'title', 'slug', 'content', 'excerpt',
                'featured_image_path', 'post_type', 'status',
                'type_category', 'published_at', 'created_at', 'updated_at',
                'deleted_at', 'pdf_viewer_enabled', 'video_url', 'author_id', 'seo_title', 'seo_description',
                'media' => [
                    '*' => [
                        'media_type', 'file_path', 'title', 'mime_type',
                        'caption', 'alt_text', 'embed_url',
                    ],
                ],
                'author' => [
                    'id', 'name', 'is_active', 'nip', 'role',
                    'last_login_at', 'created_at', 'updated_at',
                ],
            ],
            'related' => [
                '*' => [
                    'id', 'title', 'slug', 'content', 'excerpt',
                    'featured_image_path', 'post_type', 'status',
                    'type_category', 'published_at', 'created_at', 'updated_at',
                    'deleted_at', 'pdf_viewer_enabled', 'video_url', 'author_id', 'seo_title', 'seo_description',
                    'media' => [
                        '*' => [
                            'media_type', 'file_path', 'title', 'mime_type',
                            'caption', 'alt_text', 'embed_url',
                        ],
                    ],
                ],
            ],
        ]);

        // Post shape pinned by PublicPostContractTest; just verify related[] count
        $this->assertCount(1, $response->json('related'));
    }

    public function test_page_show_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/pages/'.$this->page->slug);
        $response->assertOk();

        $response->assertJsonStructure([
            'page' => [
                'id', 'title', 'slug', 'content', 'excerpt',
                'featured_image_path', 'post_type', 'status',
                'type_category', 'published_at', 'created_at', 'updated_at',
                'deleted_at', 'pdf_viewer_enabled', 'video_url', 'author_id', 'seo_title', 'seo_description',
                'media' => [
                    '*' => [
                        'media_type', 'file_path', 'title', 'mime_type',
                        'caption', 'alt_text', 'embed_url',
                    ],
                ],
                'author' => [
                    'id', 'name', 'is_active', 'nip', 'role',
                    'last_login_at', 'created_at', 'updated_at',
                ],
            ],
        ]);

        $this->assertSame('page', $response->json('page.post_type'));
    }

    public function test_homepage_shape(): void
    {
        (new PersonnelProfile)->forceFill([
            'category' => 'role_model',
            'name' => 'Role Model Contract',
            'position' => 'Panitera',
            'period' => '2026',
            'photo_path' => 'personnel-profiles/role-model.jpg',
            'sort_order' => 0,
            'is_active' => true,
        ])->save();

        $response = $this->signedGetJson('/api/v1/public/homepage');
        $response->assertOk();

        $response->assertJsonStructure([
            'settings' => [],
            'navigation' => [
                '*' => ['label', 'url', 'target', 'children'],
            ],
            'hero' => ['title', 'tagline', 'image', 'quick_links'],
            'homepage_slider' => ['autoplay', 'interval_ms', 'items'],
            'latest_topics' => ['berita', 'kegiatan', 'pengumuman', 'relaas'],
            'sidebar' => [
                'office_panels' => ['*' => ['title', 'description', 'meta']],
                'personnel_profiles' => ['*' => ['id', 'category', 'name', 'position', 'period', 'photo_url', 'href']],
                'innovation_banners' => [],
                'survey_links' => [],
                'ucapan' => [],
                'achievements' => [],
            ],
            'statistics' => ['highlights'],
            'gallery' => [],
            'surveys' => [],
            'visitor_stats' => ['total', 'today', 'week', 'month', 'year'],
            'integrations' => [
                'rss_items' => [],
                'youtube_items' => [],
                'sipp_items' => [],
                'health' => ['rss', 'youtube', 'sipp'],
            ],
        ]);
        $profileKeys = array_keys($response->json('sidebar.personnel_profiles.0'));
        sort($profileKeys);
        $this->assertSame(['category', 'href', 'id', 'name', 'period', 'photo_url', 'position'], $profileKeys);
    }

    public function test_chrome_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/chrome');
        $response->assertOk();

        $response->assertJsonStructure([
            'settings' => [],
            'navigation' => [
                'header' => [
                    '*' => ['label', 'url', 'target', 'children'],
                ],
                'footer' => [
                    '*' => ['label', 'url', 'target', 'children'],
                ],
            ],
            'visitor_stats' => ['total', 'today', 'week', 'month', 'year'],
        ]);
    }

    public function test_navigation_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/navigation');
        $response->assertOk();

        $response->assertJsonStructure([
            'header' => [
                '*' => ['label', 'url', 'target', 'children'],
            ],
            'footer' => [
                '*' => ['label', 'url', 'target', 'children'],
            ],
        ]);

        // Assert a child node appears with the same shape
        $header = collect($response->json('header'));
        $parent = $header->firstWhere('label', 'Tentang');
        $this->assertNotNull($parent);
        $this->assertNotEmpty($parent['children']);
        $child = $parent['children'][0];
        $this->assertArrayHasKey('label', $child);
        $this->assertArrayHasKey('url', $child);
        $this->assertArrayHasKey('target', $child);
        $this->assertArrayHasKey('children', $child);
    }

    public function test_gallery_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/gallery');
        $response->assertOk();

        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'title', 'media_type', 'file_path', 'file_url',
                    'thumbnail_path', 'embed_url',
                    'is_featured', 'published_at',
                ],
            ],
            'current_page',
            'per_page',
            'total',
            'from',
            'to',
            'last_page',
            // Collection-wide tab counts: the tabs must not derive their
            // labels from whatever page the reader landed on.
            'counts' => ['all', 'photo', 'video'],
        ]);

        // TICKET-01: trimmed public gallery shape — internal columns (disk,
        // source_post_id, media_file_id, is_active, sort_order, deleted_at,
        // trash_expires_at, timestamps) are absent.
        $this->assertSame(
            ['embed_url', 'file_path', 'file_url', 'is_featured', 'media_type', 'published_at', 'thumbnail_path', 'title'],
            $this->sortedKeys($response->json('data.0')),
        );
    }

    public function test_gallery_item_linked_by_media_file_id_exposes_file_url_and_keeps_legacy_file_path(): void
    {
        $mediaFile = MediaFile::factory()->create([
            'disk' => 'public',
            'path' => 'media/gallery-video-test.mp4',
            'mime_type' => 'video/mp4',
        ]);

        $legacyPath = 'gallery/legacy-poster.jpg';

        $linked = GalleryItem::factory()->create([
            'title' => 'Linked gallery video playback probe',
            'media_type' => 'video_upload',
            'file_path' => $legacyPath,
            'media_file_id' => $mediaFile->id,
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);
        $legacy = GalleryItem::factory()->create([
            'title' => 'Legacy gallery video playback probe',
            'media_type' => 'video_upload',
            'file_path' => 'gallery/legacy.mp4',
            'media_file_id' => null,
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);

        $response = $this->signedGetJson('/api/v1/public/gallery');
        $response->assertOk();

        $rows = collect($response->json('data'));
        $row = $rows->firstWhere('title', 'Linked gallery video playback probe');
        $this->assertNotNull($row, 'linked GalleryItem must appear in the public gallery response');

        // Legacy raw path stays untouched on the wire.
        $this->assertSame($legacyPath, $row['file_path']);

        // Resolved URL for the linked MediaFile is exposed alongside file_path.
        $this->assertArrayHasKey('file_url', $row, 'public gallery response must expose file_url');
        $this->assertSame($linked->fresh('mediaFile')->url, $row['file_url']);

        $legacyRow = $rows->firstWhere('title', 'Legacy gallery video playback probe');
        $this->assertNotNull($legacyRow);
        $this->assertSame('gallery/legacy.mp4', $legacyRow['file_path']);
        $this->assertSame($legacy->url, $legacyRow['file_url']);
    }

    public function test_search_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/search?q='.$this->post->title);
        $response->assertOk();

        $response->assertJsonStructure([
            'query',
            'results' => [
                '*' => ['type', 'title', 'slug', 'excerpt'],
            ],
        ]);

        // Assert both result types land when applicable
        $results = collect($response->json('results'));
        $this->assertTrue(
            $results->contains(fn ($r) => $r['type'] !== 'application'),
            'search results must include Post-derived entries'
        );
        $this->assertTrue(
            $results->contains(fn ($r) => $r['type'] === 'application'),
            'search results must include Application entries'
        );
    }

    public function test_applications_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/applications');
        $response->assertOk();

        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'id', 'name', 'slug', 'description', 'url_link',
                    'icon_path', 'banner_path', 'disk', 'category', 'location',
                    'sort_order', 'is_active', 'created_at', 'updated_at',
                ],
            ],
        ]);
    }

    public function test_case_statistics_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/case-statistics');
        $response->assertOk();

        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'id', 'period', 'case_type', 'classification',
                    'sisa_bulan_lalu', 'perkara_masuk', 'putus',
                    'minutasi', 'belum_minutasi', 'sisa',
                    'created_at', 'updated_at',
                ],
            ],
        ]);
    }

    public function test_surveys_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/surveys/latest');
        $response->assertOk();

        // Keyed by survey_type
        $response->assertJsonStructure([
            '*' => [
                'id', 'survey_type', 'period', 'score',
                'link_detail', 'summary',
                'respondents_total', 'respondents_male', 'respondents_female',
                'edu_tidak_sekolah', 'edu_sd', 'edu_smp', 'edu_sma_smk',
                'edu_d1', 'edu_d2', 'edu_d3', 'edu_d4', 'edu_s1', 'edu_s2', 'edu_s3',
                'created_at', 'updated_at',
            ],
        ]);
    }

    public function test_jadwal_sidang_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/jadwal-sidang');
        $response->assertOk();

        $response->assertJsonStructure([
            'data' => [
                '*' => [
                    'id', 'external_id', 'hearing_date', 'hearing_time',
                    'case_number', 'agenda', 'courtroom', 'parties_summary',
                    'source_url', 'raw_payload', 'is_active',
                    'created_at', 'updated_at',
                    'last_seen_at', 'deactivated_at',
                ],
            ],
            'current_page',
            'per_page',
            'total',
            'from',
            'to',
            'last_page',
        ]);
    }

    public function test_rss_shape(): void
    {
        $response = $this->signedGetJson('/api/v1/public/rss');
        $response->assertOk();

        $response->assertJsonStructure([
            'data' => [
                '*' => ['id', 'source_name', 'title', 'link_url', 'summary', 'published_at'],
            ],
            'meta' => ['total', 'per_page', 'current_page', 'last_page', 'has_more'],
        ]);
    }

    // ---------------------------------------------------------------
    // internal-column leak guard
    // ---------------------------------------------------------------

    public function test_post_index_does_not_leak_internal_columns(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts');
        $response->assertOk();
        $post = $response->json('data.0');

        foreach ([
            'media_items',
            'is_temporary', 'temp_expires_at',
            'featured_image_disk', 'sync_to_gallery', 'is_featured',
        ] as $field) {
            $this->assertArrayNotHasKey($field, $post, "Post index leaked internal field: {$field}");
        }
    }

    public function test_post_show_does_not_leak_internal_columns(): void
    {
        $response = $this->signedGetJson('/api/v1/public/posts/'.$this->post->slug);
        $response->assertOk();
        $post = $response->json('post');

        foreach ([
            'media_items',
            'is_temporary', 'temp_expires_at',
            'featured_image_disk', 'sync_to_gallery', 'is_featured',
        ] as $field) {
            $this->assertArrayNotHasKey($field, $post, "Post show leaked internal field: {$field}");
        }
    }

    public function test_page_show_does_not_leak_internal_columns(): void
    {
        $response = $this->signedGetJson('/api/v1/public/pages/'.$this->page->slug);
        $response->assertOk();
        $page = $response->json('page');

        foreach ([
            'media_items',
            'is_temporary', 'temp_expires_at',
            'featured_image_disk', 'sync_to_gallery', 'is_featured',
        ] as $field) {
            $this->assertArrayNotHasKey($field, $page, "Page show leaked internal field: {$field}");
        }
    }
}
