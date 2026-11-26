<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Post;
use App\Models\RssItem;
use App\Services\Integrations\RssSyncService;
use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use InvalidArgumentException;
use RuntimeException;
use Tests\TestCase;

/**
 * The approved judicial feed list mixes RSS/Atom XML sources with the
 * official WordPress JSON posts endpoint (the PT website RSS feed is
 * disabled). JSON sources must honour every contract the XML path already
 * has: SSRF and redirect rejection, idempotent RssItem storage (never a CMS
 * Post), safe http(s) links with a safe configured fallback, plain-text
 * titles and stripped summaries, and all-or-nothing writes when a payload
 * is invalid.
 */
class JudicialRssSyncTest extends TestCase
{
    use RefreshDatabase;

    private const WP_URL = 'https://1.1.1.1/wp-json/wp/v2/posts';

    private const RSS_URL = 'https://1.1.1.1/feed.xml';

    public function test_syncs_wordpress_json_posts_as_plain_text_items(): void
    {
        Http::fake([
            self::WP_URL => $this->wpResponse($this->wpPosts()),
        ]);

        $count = (new RssSyncService)->sync(['Berita MA' => self::WP_URL]);

        $this->assertSame(3, $count);
        $this->assertSame(3, RssItem::query()->count());

        $items = RssItem::query()->get();
        $this->assertSame(
            ['Agenda — Sidang Uji', 'Beban Kerja', 'Berita Penting & Pengumuman'],
            $items->pluck('title')->sort()->values()->all(),
        );

        $html = $items->firstWhere('title', 'Berita Penting & Pengumuman');
        $this->assertNotNull($html, 'Rendered HTML and entities must be normalized to plain text.');
        $this->assertSame('Berita MA', $html->source_name);
        $this->assertSame(self::WP_URL, $html->source_url);
        $this->assertSame('Ringkasan pertama', $html->summary);
        $this->assertSame('https://1.1.1.1/berita/satu', $html->link_url);
        $this->assertNotNull($html->published_at);

        // Unsafe link shapes fall back to the configured (SSRF-validated) source URL.
        $javascript = $items->firstWhere('title', 'Agenda — Sidang Uji');
        $this->assertNotNull($javascript);
        $this->assertSame(self::WP_URL, $javascript->link_url);

        $protocolRelative = $items->firstWhere('title', 'Beban Kerja');
        $this->assertNotNull($protocolRelative);
        $this->assertSame(self::WP_URL, $protocolRelative->link_url);
    }

    public function test_repeated_wordpress_sync_updates_rows_instead_of_duplicating(): void
    {
        $updated = $this->wpPosts();
        $updated[0]['title']['rendered'] = 'Judul Diperbarui';
        Http::fake([
            self::WP_URL => Http::sequence()
                ->push($this->wpPosts(), 200, ['Content-Type' => 'application/json'])
                ->push($updated, 200, ['Content-Type' => 'application/json']),
        ]);

        $this->assertSame(3, (new RssSyncService)->sync(['Berita MA' => self::WP_URL]));
        $this->assertSame(3, RssItem::query()->count());

        $this->assertSame(3, (new RssSyncService)->sync(['Berita MA' => self::WP_URL]));
        $this->assertSame(3, RssItem::query()->count());
        $this->assertDatabaseHas('rss_items', ['title' => 'Judul Diperbarui']);
        $this->assertDatabaseMissing('rss_items', ['title' => 'Berita Penting & Pengumuman']);

        // External integration rows stay in rss_items; they are never CMS posts.
        $this->assertSame(0, Post::query()->count());
    }

    public function test_syncs_a_mixed_source_list_of_rss_xml_and_wordpress_json(): void
    {
        Http::fake([
            self::WP_URL => $this->wpResponse(array_slice($this->wpPosts(), 0, 2)),
            self::RSS_URL => $this->rssResponse('bd-001', 'Agenda Badilum'),
        ]);

        $count = (new RssSyncService)->sync([
            'Berita MA' => self::WP_URL,
            'Pengumuman Badilum' => self::RSS_URL,
        ]);

        $this->assertSame(3, $count);
        $this->assertSame(3, RssItem::query()->count());
        $this->assertDatabaseHas('rss_items', [
            'guid' => 'rss:'.hash('sha256', self::RSS_URL).':'.sha1('bd-001'),
            'title' => 'Agenda Badilum',
            'source_name' => 'Pengumuman Badilum',
            'source_url' => self::RSS_URL,
        ]);
        $this->assertSame(2, RssItem::query()->where('source_name', 'Berita MA')->count());

        Http::assertSent(fn (Request $request): bool => $request->url() === self::WP_URL);
        Http::assertSent(fn (Request $request): bool => $request->url() === self::RSS_URL);
    }

    public function test_rejects_wordpress_error_object_without_persisting_anything(): void
    {
        Http::fake([
            self::WP_URL => Http::response(
                json_encode(['error' => 'Invalid request.']),
                200,
                ['Content-Type' => 'application/json'],
            ),
        ]);

        $this->assertRejectedWithoutWrites(['Berita MA' => self::WP_URL]);
    }

    public function test_rejects_malformed_row_before_persisting_the_valid_ones(): void
    {
        $posts = $this->wpPosts();
        // Second row carries no id, no link and no usable title: the whole
        // payload must be rejected, not partially written.
        unset($posts[1]['id'], $posts[1]['link']);
        $posts[1]['title'] = ['rendered' => null];

        Http::fake([
            self::WP_URL => $this->wpResponse($posts),
        ]);

        $this->assertRejectedWithoutWrites(['Berita MA' => self::WP_URL]);
    }

    public function test_rejects_private_wordpress_source_before_any_request(): void
    {
        Http::fake();

        $rejected = null;

        try {
            (new RssSyncService)->sync(['Berita MA' => 'http://192.168.1.5/wp-json/wp/v2/posts']);
        } catch (InvalidArgumentException $exception) {
            $rejected = $exception;
        }

        $this->assertNotNull($rejected, 'Private hosts must be rejected before any request.');
        Http::assertNothingSent();
        $this->assertSame(0, RssItem::query()->count());
    }

    public function test_rejects_redirecting_wordpress_source_without_following_it(): void
    {
        Http::fake([
            self::WP_URL => Http::response('', 302, ['Location' => 'http://10.0.0.1/internal']),
        ]);

        $rejected = null;

        try {
            (new RssSyncService)->sync(['Berita MA' => self::WP_URL]);
        } catch (RuntimeException $exception) {
            $rejected = $exception;
        }

        $this->assertNotNull($rejected, 'Redirecting sources must be rejected.');
        $this->assertStringContainsString('redirects are not allowed', $rejected->getMessage());
        $this->assertSame(0, RssItem::query()->count());
    }

    /**
     * A rejected payload must leave no rows behind. The service may either
     * throw (aborting the run) or return zero synced items — both are valid
     * rejection styles — so the invariant asserted here is "no writes".
     *
     * @param  array<string, string>  $sources
     */
    private function assertRejectedWithoutWrites(array $sources): void
    {
        $count = null;
        $rejected = null;

        try {
            $count = (new RssSyncService)->sync($sources);
        } catch (\Throwable $exception) {
            $rejected = $exception;
        }

        if ($rejected === null) {
            $this->assertSame(0, $count, 'A rejected source must report zero synced items.');
        }

        $this->assertSame(0, RssItem::query()->count());
    }

    /**
     * Official WordPress JSON posts payload: rendered HTML arrives under
     * `title.rendered` / `excerpt.rendered`.
     *
     * @return array<int, array<string, mixed>>
     */
    private function wpPosts(): array
    {
        return [
            [
                'id' => 101,
                'date' => '2026-10-01T08:30:00',
                'link' => 'https://1.1.1.1/berita/satu',
                'title' => ['rendered' => 'Berita <b>Penting</b> &amp; Pengumuman'],
                'excerpt' => ['rendered' => '<p>Ringkasan pertama</p>'],
            ],
            [
                'id' => 102,
                'date' => '2026-10-02T09:15:00',
                'link' => 'javascript:alert(1)',
                'title' => ['rendered' => 'Agenda &#8212; Sidang <i>Uji</i>'],
                'excerpt' => ['rendered' => '<p>Ringkasan kedua</p>'],
            ],
            [
                'id' => 103,
                'date' => '2026-10-03T10:00:00',
                'link' => '//evil.example/potong',
                'title' => ['rendered' => 'Beban Kerja'],
                'excerpt' => ['rendered' => '<p>Ringkasan ketiga</p>'],
            ],
        ];
    }

    /**
     * Http::response() resolves through a promise in this Laravel version,
     * so no return type is declared — Http::fake() accepts both.
     *
     * @param  array<int, array<string, mixed>>  $posts
     * @return Response|PromiseInterface
     */
    private function wpResponse(array $posts)
    {
        return Http::response(
            json_encode($posts),
            200,
            ['Content-Type' => 'application/json'],
        );
    }

    /** @return Response|PromiseInterface */
    private function rssResponse(string $guid, string $title)
    {
        $xml = '<?xml version="1.0"?><rss version="2.0"><channel>'
            .'<item><guid>'.$guid.'</guid><title>'.$title.'</title>'
            .'<link>https://1.1.1.1/badilum</link>'
            .'<description>Ringkasan Badilum</description></item>'
            .'</channel></rss>';

        return Http::response($xml, 200, ['Content-Type' => 'application/xml']);
    }
}
