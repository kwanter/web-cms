<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Support\PreviewUrl;
use Illuminate\Foundation\Bootstrap\LoadConfiguration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Facade;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Symfony\Component\HttpFoundation\Cookie;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class PreviewApiTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private const PDF_A_BYTES = "%PDF-1.4\nPDF-A-FIXTURE-BYTES";

    private const PDF_B_BYTES = "%PDF-1.4\nPDF-B-FIXTURE-BYTES";

    private const PDF_A_PATH = 'attachments/a.pdf';

    private const PDF_B_PATH = 'attachments/b.pdf';

    /** Public API origin — the canonical public read/preview host. */
    private const PUBLIC_API_ORIGIN = 'https://api.pn-tanahgrogot.go.id';

    /** CMS API origin — the isolated admin-only alias the CMS browser talks to. */
    private const CMS_API_ORIGIN = 'https://admin-api.pn-tanahgrogot.go.id';

    /** Public website origin — canonical pages and preview pages live here. */
    private const PUBLIC_FRONTEND_ORIGIN = 'https://pn-tanahgrogot.go.id';

    /** CMS SPA origin — the only credentialed browser origin. */
    private const CMS_FRONTEND_ORIGIN = 'https://admin.pn-tanahgrogot.go.id';

    private const ADMIN_NIP = '123456789012345678';

    private const ADMIN_PASSWORD = 'password123';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('public');

        // The public API origin is the canonical APP_URL in production.
        config(['app.url' => self::PUBLIC_API_ORIGIN]);
    }

    public function test_signed_preview_routes_allow_unpublished_posts_and_pages(): void
    {
        $user = User::factory()->create();

        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
            'author_id' => $user->id,
        ]);

        $page = Post::query()->create([
            'title' => 'Draft Halaman',
            'slug' => 'draft-halaman',
            'post_type' => 'page',
            'status' => 'draft',
            'author_id' => $user->id,
        ]);

        $postUrl = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $post]);
        $pageUrl = URL::temporarySignedRoute('api.v1.public.previews.pages', now()->addMinutes(5), ['post' => $page]);

        $this->signedGetJson($postUrl)
            ->assertOk()
            ->assertJsonPath('post.slug', 'draft-berita');

        $this->signedGetJson($pageUrl)
            ->assertOk()
            ->assertJsonPath('page.slug', 'draft-halaman');
    }

    public function test_unsigned_preview_requests_are_forbidden(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $this->getJson("/api/v1/public/previews/posts/{$post->id}")
            ->assertUnauthorized();
    }

    public function test_hmac_signed_but_laravel_unsigned_preview_requests_are_forbidden(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $this->signedGetJson("/api/v1/public/previews/posts/{$post->id}")
            ->assertForbidden();
    }

    public function test_tampered_preview_signature_is_forbidden(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Berita',
            'slug' => 'draft-berita',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);

        $url = URL::temporarySignedRoute('api.v1.public.previews.posts', now()->addMinutes(5), ['post' => $post]);
        $tamperedUrl = preg_replace('/signature=[^&]+/', 'signature=invalid', $url);

        $this->signedGetJson($tamperedUrl ?: $url)
            ->assertForbidden();
    }

    public function test_preview_url_expires_within_fifteen_minutes(): void
    {
        $post = Post::query()->create([
            'title' => 'Draft Preview TTL',
            'slug' => 'draft-preview-ttl',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
        ]);
        $startedAt = now()->timestamp;

        parse_str((string) parse_url(PreviewUrl::for($post, 'posts'), PHP_URL_QUERY), $params);

        $this->assertGreaterThan($startedAt, (int) ($params['expires'] ?? 0));
        $this->assertLessThanOrEqual($startedAt + 900, (int) ($params['expires'] ?? 0));
    }

    // -----------------------------------------------------------------
    // T05: signed /storage proof (kind/id/expires/signature) for
    // draft-anchored PDFs.
    // -----------------------------------------------------------------

    public function test_draft_post_proof_allows_only_exact_pdf_a(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->get($url);

        $response->assertOk();
        $this->assertSame(self::PDF_A_BYTES, $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
    }

    public function test_draft_page_proof_allows_exact_pdf_a(): void
    {
        $draft = $this->seedDraftPostWithAnchor('page', 'pages');

        $proof = $this->proofParts($draft, 'pages');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'pages', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->get($url);

        $response->assertOk();
        $this->assertSame(self::PDF_A_BYTES, $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
    }

    public function test_draft_proof_does_not_allow_different_pdf(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');
        $this->seedLocalPdf(self::PDF_B_PATH, self::PDF_B_BYTES);

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_B_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_altered_resource_id_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');
        $other = Post::query()->create([
            'title' => 'Draft Other',
            'slug' => 'draft-other',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
            'content' => '<p><a href="/storage/'.self::PDF_A_PATH.'">a</a></p>',
        ]);

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $other->id, $proof['expires'], $proof['signature']);

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_altered_kind_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'pages', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_tampered_signature_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], 'tampered-signature');

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_expired_proof_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $this->travel(16)->minutes();

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_denies_after_persisted_anchor_removed(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $draft->update(['content' => '<p>No attachment link remains.</p>']);
        $draft->refresh();
        $this->assertStringNotContainsString(self::PDF_A_PATH, (string) $draft->content);

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_unknown_query_key_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature'])
            .'&debug=1';

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_draft_proof_with_duplicate_query_key_denies_without_pdf_bytes(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = '/storage/'.self::PDF_A_PATH
            .'?kind=posts&id='.$draft->id
            .'&expires='.$proof['expires']
            .'&signature='.$proof['signature']
            .'&kind=posts';

        $response = $this->get($url);

        $response->assertNotFound();
        $this->assertProofDenial($response);
    }

    public function test_published_pdf_remains_readable_after_preview_proof_expires(): void
    {
        $this->seedLocalPdf(self::PDF_A_PATH, self::PDF_A_BYTES);

        Post::query()->create([
            'title' => 'Published A',
            'slug' => 'published-a',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/'.self::PDF_A_PATH.'">a</a></p>',
        ]);

        $draft = Post::query()->create([
            'title' => 'Draft A',
            'slug' => 'draft-a',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'draft',
            'content' => '<p><a href="/storage/'.self::PDF_A_PATH.'">a</a></p>',
        ]);

        $proof = $this->proofParts($draft, 'posts');

        $this->travel(16)->minutes();

        $expiredProofUrl = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);
        $this->get($expiredProofUrl)->assertNotFound();

        $response = $this->get('/storage/'.self::PDF_A_PATH);

        $response->assertOk();
        $this->assertSame(self::PDF_A_BYTES, $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
    }

    public function test_draft_proof_applies_to_head_signed_read(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->call('HEAD', $url);

        $response->assertOk();
        $this->assertSame('', $response->getContent());
        $this->assertStringContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
    }

    public function test_draft_proof_applies_to_range_signed_read(): void
    {
        $draft = $this->seedDraftPostWithAnchor('post', 'posts');

        $proof = $this->proofParts($draft, 'posts');
        $url = $this->storageProofUrl(self::PDF_A_PATH, 'posts', $draft->id, $proof['expires'], $proof['signature']);

        $response = $this->call('GET', $url, [], [], [], ['HTTP_RANGE' => 'bytes=0-3']);

        $response->assertStatus(206);
        $this->assertSame(substr(self::PDF_A_BYTES, 0, 4), $response->streamedContent() ?? $response->getContent());
        $this->assertStringContainsString(
            'bytes 0-3/'.strlen(self::PDF_A_BYTES),
            $response->headers->get('Content-Range', '')
        );
    }

    // -----------------------------------------------------------------
    // Ticket-007: previews are minted for the public origins even when
    // the CMS request arrives through the nested admin API alias.
    //
    // Contract (design: "Origin, Cookie, and API Contract", REQ-005):
    //   - The preview page is a public-frontend URL (public FRONTEND_URL),
    //     never a CMS-origin URL.
    //   - The Laravel signature travels with the public API origin, so it
    //     validates on api.pn... and never on api.admin....
    //   - Minting a preview must not repoint the shared URL generator
    //     away from the incoming CMS host.
    // -----------------------------------------------------------------

    /**
     * @return array<string, array{string}>
     */
    public static function previewKindProvider(): array
    {
        return [
            'posts' => ['posts'],
            'pages' => ['pages'],
        ];
    }

    public function test_frontend_url_config_maps_the_public_frontend_origin(): void
    {
        $this->assertArrayHasKey(
            'frontend_url',
            config('app'),
            'The app config must carry the public frontend origin used for preview pages.',
        );

        $this->assertSame(
            self::PUBLIC_FRONTEND_ORIGIN,
            config('app.frontend_url'),
            'app.frontend_url must resolve from the public FRONTEND_URL.',
        );

        $this->assertSame(
            config('cors.frontend_url'),
            config('app.frontend_url'),
            'app.frontend_url must share the FRONTEND_URL source with the public CORS origin.',
        );

        $this->assertNotSame(
            config('app.url'),
            config('app.frontend_url'),
            'app.frontend_url must not be the public API origin (APP_URL).',
        );

        $this->assertNotSame(
            config('cors.cms_frontend_url'),
            config('app.frontend_url'),
            'app.frontend_url must not be the CMS origin (CMS_FRONTEND_URL).',
        );
    }

    public function test_frontend_url_config_follows_the_frontend_url_environment_value(): void
    {
        $resolved = $this->resolveFrontendUrlConfigWith('https://alt-frontend.example.test');

        $this->assertSame(
            'https://alt-frontend.example.test',
            $resolved,
            'app.frontend_url must be mapped from FRONTEND_URL instead of a hardcoded origin.',
        );
    }

    #[DataProvider('previewKindProvider')]
    public function test_preview_page_url_generated_on_the_cms_api_host_uses_the_public_frontend_origin(string $plural): void
    {
        $post = $this->draftPost($plural);

        $this->bindCmsApiRequest($this->adminPreviewPath($plural, $post->id));

        $previewUrl = PreviewUrl::for($post, $plural);

        $this->assertSame(
            self::PUBLIC_FRONTEND_ORIGIN.'/preview/'.$plural.'/'.$post->id,
            $this->urlWithoutQuery($previewUrl),
            'The preview page must be minted on the public frontend origin, never on the incoming CMS host.',
        );
    }

    #[DataProvider('previewKindProvider')]
    public function test_preview_signature_generated_on_the_cms_api_host_validates_only_on_the_public_api_origin(string $plural): void
    {
        $post = $this->draftPost($plural);

        $this->bindCmsApiRequest($this->adminPreviewPath($plural, $post->id));

        $params = $this->previewQuery(PreviewUrl::for($post, $plural));

        $this->assertTrue(
            URL::hasValidSignature(Request::create($this->publicApiPreviewUrl($plural, $post->id, $params))),
            'The preview signature must validate against the public API origin.',
        );

        $this->assertFalse(
            URL::hasValidSignature(Request::create($this->cmsApiPreviewUrl($plural, $post->id, $params))),
            'The preview signature must not validate against the CMS API origin.',
        );
    }

    #[DataProvider('previewKindProvider')]
    public function test_generating_a_preview_on_the_cms_api_host_leaves_the_shared_url_generator_on_the_cms_host(string $plural): void
    {
        $post = $this->draftPost($plural);

        $this->bindCmsApiRequest($this->adminPreviewPath($plural, $post->id));

        $sharedRoute = URL::route('api.v1.public.previews.'.$plural, ['post' => $post->id]);
        $params = $this->previewQuery(PreviewUrl::for($post, $plural));

        $this->assertTrue(
            URL::hasValidSignature(Request::create($this->publicApiPreviewUrl($plural, $post->id, $params))),
            'A warmed shared route generator must not bind the preview signature to the CMS host.',
        );
        $this->assertSame(
            $sharedRoute,
            URL::route('api.v1.public.previews.'.$plural, ['post' => $post->id]),
        );

        $this->assertSame(
            self::CMS_API_ORIGIN,
            rtrim(URL::to('/'), '/'),
            'Minting a preview must not repoint the shared URL generator away from the incoming CMS host.',
        );
    }

    #[DataProvider('previewKindProvider')]
    public function test_admin_preview_endpoint_on_the_cms_api_host_returns_a_public_frontend_preview_url(string $plural): void
    {
        $post = $this->draftPost($plural);

        $session = $this->loginCmsSession();

        $response = $this->withUnencryptedCookie((string) config('session.cookie'), $session)
            ->withHeader('Origin', self::CMS_FRONTEND_ORIGIN)
            ->getJson(self::CMS_API_ORIGIN.$this->adminPreviewPath($plural, $post->id));

        $response->assertOk();

        $previewUrl = (string) $response->json('preview_url');

        $this->assertStringStartsWith(
            self::PUBLIC_FRONTEND_ORIGIN.'/preview/'.$plural.'/'.$post->id,
            $previewUrl,
            'The admin preview endpoint must hand the CMS a public-frontend preview URL.',
        );

        $params = $this->previewQuery($previewUrl);

        // The minted signature must work over a real, HMAC-signed HTTP read
        // against the public API origin.
        $this->signedGetJson($this->publicApiPreviewUrl($plural, $post->id, $params))
            ->assertOk()
            ->assertJsonPath($plural === 'pages' ? 'page.slug' : 'post.slug', $post->slug);
    }

    private function seedLocalPdf(string $path, string $bytes): void
    {
        Storage::disk('local')->put($path, $bytes);

        MediaFile::factory()->create([
            'disk' => 'local',
            'mime_type' => 'application/pdf',
            'path' => $path,
            'size' => strlen($bytes),
        ]);
    }

    private function seedDraftPostWithAnchor(string $postType, string $plural): Post
    {
        $this->seedLocalPdf(self::PDF_A_PATH, self::PDF_A_BYTES);

        return Post::query()->create([
            'title' => 'Draft '.$plural.' A',
            'slug' => 'draft-'.$plural.'-a-'.str()->random(6),
            'post_type' => $postType,
            'type_category' => $postType === 'post' ? 'berita' : null,
            'status' => 'draft',
            'content' => '<p><a href="/storage/'.self::PDF_A_PATH.'">a</a></p>',
        ]);
    }

    /**
     * Real 15-minute PreviewUrl signature (not mocked), split into parts.
     *
     * @return array{expires: string, signature: string}
     */
    private function proofParts(Post $post, string $plural): array
    {
        $previewUrl = PreviewUrl::for($post, $plural);

        parse_str((string) parse_url($previewUrl, PHP_URL_QUERY), $params);

        $this->assertNotEmpty($params['expires'] ?? null);
        $this->assertNotEmpty($params['signature'] ?? null);

        return [
            'expires' => (string) $params['expires'],
            'signature' => (string) $params['signature'],
        ];
    }

    private function storageProofUrl(string $pdfPath, string $kind, int|string $id, string $expires, string $signature): string
    {
        return self::PUBLIC_API_ORIGIN.'/storage/'.$pdfPath
            .'?kind='.$kind
            .'&id='.$id
            .'&expires='.$expires
            .'&signature='.$signature;
    }

    private function assertProofDenial(TestResponse $response): void
    {
        $this->assertStringContainsString('private', $response->headers->get('Cache-Control', ''));
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control', ''));
        $this->assertSame('', $response->getContent());
        $this->assertStringNotContainsString('application/pdf', $response->headers->get('Content-Type', ''));
        $this->assertStringNotContainsString('%PDF', $response->getContent());
    }

    /**
     * A draft post or page, depending on the preview collection.
     */
    private function draftPost(string $plural): Post
    {
        return Post::query()->create([
            'title' => 'Draft '.ucfirst($plural).' Origin',
            'slug' => 'draft-'.$plural.'-origin-'.str()->random(6),
            'post_type' => $plural === 'pages' ? 'page' : 'post',
            'type_category' => $plural === 'pages' ? null : 'berita',
            'status' => 'draft',
        ]);
    }

    /**
     * Simulate an incoming request that is rooted at the CMS API alias, so
     * the shared URL generator resolves against that host.
     */
    private function bindCmsApiRequest(string $path): void
    {
        $this->app->instance('request', Request::create(self::CMS_API_ORIGIN.$path, 'GET'));
    }

    private function adminPreviewPath(string $plural, int|string $id): string
    {
        return '/api/v1/admin/'.($plural === 'pages' ? 'pages' : 'posts').'/'.$id.'/preview';
    }

    /**
     * @return array{expires: string, signature: string}
     */
    private function previewQuery(string $previewUrl): array
    {
        parse_str((string) parse_url($previewUrl, PHP_URL_QUERY), $params);

        $this->assertNotEmpty($params['expires'] ?? null, 'The preview URL must carry an expiry.');
        $this->assertNotEmpty($params['signature'] ?? null, 'The preview URL must carry a signature.');

        return [
            'expires' => (string) $params['expires'],
            'signature' => (string) $params['signature'],
        ];
    }

    /**
     * @param  array{expires: string, signature: string}  $params
     */
    private function publicApiPreviewUrl(string $plural, int|string $id, array $params): string
    {
        return self::PUBLIC_API_ORIGIN.'/api/v1/public/previews/'.$plural.'/'.$id
            .'?expires='.$params['expires'].'&signature='.$params['signature'];
    }

    /**
     * @param  array{expires: string, signature: string}  $params
     */
    private function cmsApiPreviewUrl(string $plural, int|string $id, array $params): string
    {
        return self::CMS_API_ORIGIN.'/api/v1/public/previews/'.$plural.'/'.$id
            .'?expires='.$params['expires'].'&signature='.$params['signature'];
    }

    private function urlWithoutQuery(string $url): string
    {
        $parts = parse_url($url);

        $origin = ($parts['scheme'] ?? '').'://'.($parts['host'] ?? '')
            .(isset($parts['port']) ? ':'.$parts['port'] : '');

        return $origin.($parts['path'] ?? '');
    }

    /**
     * Re-resolve the application configuration with a different FRONTEND_URL
     * and return the resulting app.frontend_url. The configuration repository
     * and the environment are restored afterwards.
     */
    private function resolveFrontendUrlConfigWith(string $frontendUrl): mixed
    {
        $originalConfig = $this->app->make('config');

        $originalEnv = $_ENV['FRONTEND_URL'] ?? null;
        $originalServer = $_SERVER['FRONTEND_URL'] ?? null;
        $originalPutenv = getenv('FRONTEND_URL');

        $_ENV['FRONTEND_URL'] = $frontendUrl;
        $_SERVER['FRONTEND_URL'] = $frontendUrl;
        putenv('FRONTEND_URL='.$frontendUrl);

        try {
            (new LoadConfiguration)->bootstrap($this->app);

            return config('app.frontend_url');
        } finally {
            $this->app->instance('config', $originalConfig);
            Facade::clearResolvedInstance('config');

            if ($originalEnv === null) {
                unset($_ENV['FRONTEND_URL']);
            } else {
                $_ENV['FRONTEND_URL'] = $originalEnv;
            }

            if ($originalServer === null) {
                unset($_SERVER['FRONTEND_URL']);
            } else {
                $_SERVER['FRONTEND_URL'] = $originalServer;
            }

            if ($originalPutenv === false) {
                putenv('FRONTEND_URL');
            } else {
                putenv('FRONTEND_URL='.$originalPutenv);
            }
        }
    }

    /**
     * Log in through the CMS origin and return the raw session cookie value.
     */
    private function loginCmsSession(): string
    {
        User::query()->firstOrCreate(
            ['nip' => self::ADMIN_NIP],
            [
                'name' => 'Admin Preview',
                'password' => self::ADMIN_PASSWORD,
                'role' => 'admin_it',
                'is_active' => true,
            ],
        );

        $response = $this->withHeader('Origin', self::CMS_FRONTEND_ORIGIN)
            ->postJson(self::CMS_API_ORIGIN.'/api/v1/auth/login', [
                'nip' => self::ADMIN_NIP,
                'password' => self::ADMIN_PASSWORD,
            ]);

        $response->assertOk();

        $cookie = collect($response->headers->getCookies())
            ->first(fn (Cookie $cookie): bool => $cookie->getName() === (string) config('session.cookie'));

        $this->assertNotNull(
            $cookie,
            'Expected the CMS login to issue a session cookie; headers: '
                .json_encode($response->headers->all()),
        );

        return (string) $cookie->getValue();
    }
}
