<?php

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use App\Models\User;
use App\Support\PreviewUrl;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Testing\TestResponse;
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

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('local');
        Storage::fake('public');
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
        return '/storage/'.$pdfPath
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
}
