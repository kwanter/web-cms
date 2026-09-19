<?php

namespace Tests\Feature;

use App\Models\CaseStatistic;
use App\Models\Post;
use App\Models\User;
use App\Services\HomepageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * Regression coverage for the cached homepage payload shape.
 *
 * The homepage is the highest-traffic page and its payload is cached.
 * This test locks in two properties:
 *   1. latestPosts does not lazy-load the author relation (no N+1).
 *   2. The serialized post arrays stay lean (no author key).
 *
 * If a future change makes the homepage eager-load or serialize author,
 * the cache size grows and the test fails so the change is deliberate.
 */
class HomepagePayloadShapeTest extends TestCase
{
    use RefreshDatabase;

    public function test_latest_posts_payload_excludes_author_relation(): void
    {
        $author = User::factory()->create(['role' => 'staff_humas']);

        Post::factory()->count(3)->create([
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'author_id' => $author->id,
            'published_at' => now()->subHour(),
        ]);

        $posts = app(HomepageService::class)->latestPosts('berita', 5);

        $this->assertCount(3, $posts);

        foreach ($posts as $post) {
            $this->assertArrayNotHasKey(
                'author',
                $post,
                'latestPosts serialized the author relation. Either eager-load it deliberately (and update this test) or keep the payload lean.'
            );
        }
    }

    public function test_homepage_highlights_exclude_traffic_cases(): void
    {
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'case_type' => 'pidana',
            'classification' => 'Perkara Lalu-Lintas',
            'perkara_masuk' => 89,
        ]);
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'case_type' => 'pidana',
            'classification' => 'Tindak Pidana Lalu Lintas',
            'perkara_masuk' => 7,
        ]);
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'case_type' => 'perdata',
            'classification' => 'Gugatan',
            'perkara_masuk' => 12,
        ]);
        CaseStatistic::factory()->create([
            'period' => '2026-09',
            'case_type' => 'perdata',
            'classification' => 'Permohonan Konsinyasi',
            'perkara_masuk' => 3,
        ]);

        $payload = app(HomepageService::class)->make();

        $classifications = collect($payload['statistics']['highlights'])
            ->pluck('classification')
            ->all();

        $this->assertNotContains('Perkara Lalu-Lintas', $classifications);
        $this->assertNotContains('Tindak Pidana Lalu Lintas', $classifications);
        $this->assertContains('Gugatan', $classifications);
        $this->assertContains('Permohonan Konsinyasi', $classifications);

        // The full statistics feed keeps every row — the exclusion is a
        // homepage-display choice, not a data change.
        $public = $this->signedGetJson('/api/v1/public/case-statistics')
            ->assertOk();

        $this->assertTrue(collect($public->json('data'))->contains(
            fn (array $row) => $row['classification'] === 'Perkara Lalu-Lintas',
        ));
    }

    /**
     * Runtime (legacy) signature: timestamp.GET./path.sha256(empty body),
     * HMAC-SHA256 with the configured shared secret. Path must include the
     * leading slash — ValidateApiSignature signs '/'.ltrim($request->path(), '/').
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
}
