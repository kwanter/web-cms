<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Console\Commands\AuditWordPressRestImport;
use App\Models\ImportMapping;
use App\Models\ImportRun;
use App\Models\MediaFile;
use App\Models\Post;
use App\Support\Imports\ImportAudit;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class WordPressRestImportAuditTest extends TestCase
{
    use RefreshDatabase;

    public function test_audit_reports_imported_posts_with_remaining_in_scope_source_site_image_urls(): void
    {
        $this->seedImportedPost(
            slug: 'lelang-kursi',
            title: 'Lelang Kursi',
            content: '<p>Intro</p><img src="https://old.test/wp-content/uploads/2026/05/kursi.jpg" alt="kursi">',
            mediaItems: [],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertSame(1, $report['posts_scanned']);
        $this->assertSame(1, $report['posts_with_unresolved']);
        $this->assertTrue($report['has_unresolved']);
        $this->assertCount(1, $report['unresolved']);
        $this->assertSame('https://old.test/wp-content/uploads/2026/05/kursi.jpg', $report['unresolved'][0]['url']);
        $this->assertSame(0, count($report['external_host']));
        $this->assertSame(0, count($report['non_image_uploads']));
    }

    public function test_audit_does_not_flag_external_host_image_urls_as_unresolved(): void
    {
        $this->seedImportedPost(
            slug: 'post-with-cdn',
            title: 'Post With CDN',
            content: '<p>Hello</p><img src="https://images.example.com/wp-content/uploads/2026/05/photo.jpg" alt="x">',
            mediaItems: [],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['unresolved']);
        $this->assertCount(1, $report['external_host']);
        $this->assertSame('https://images.example.com/wp-content/uploads/2026/05/photo.jpg', $report['external_host'][0]['url']);
    }

    public function test_audit_classifies_non_image_source_site_upload_urls_separately(): void
    {
        $this->seedImportedPost(
            slug: 'pengumuman-pdf',
            title: 'Pengumuman PDF',
            content: '<p>See</p><a href="https://old.test/wp-content/uploads/2026/05/formulir.pdf">Formulir</a>',
            mediaItems: [],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['unresolved']);
        $this->assertCount(1, $report['non_image_uploads']);
        $this->assertStringEndsWith('formulir.pdf', $report['non_image_uploads'][0]['url']);
    }

    public function test_audit_reports_manual_followup_urls_separately(): void
    {
        $this->seedImportedPost(
            slug: 'with-manual-followup',
            title: 'Manual Followup',
            content: '<p>Body</p><img src="https://old.test/wp-content/uploads/2026/05/manual.jpg" alt="x">',
            mediaItems: [],
        );

        $report = (new ImportAudit('https://old.test', [
            'https://old.test/wp-content/uploads/2026/05/manual.jpg',
        ]))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['unresolved']);
        $this->assertCount(1, $report['manual_followup']);
    }

    public function test_audit_reports_localized_images_with_missing_media_file_row(): void
    {
        $missingMediaId = 999_999;
        $this->seedImportedPost(
            slug: 'with-missing-media',
            title: 'Missing Media',
            content: '<p>Body</p><img src="/storage/imports/wordpress/2026/05/missing.jpg" alt="x">',
            mediaItems: [
                [
                    'id' => $missingMediaId,
                    'title' => 'missing.jpg',
                    'file_path' => 'imports/wordpress/2026/05/missing.jpg',
                    'mime_type' => 'image/jpeg',
                    'source' => 'wordpress-rest',
                    'original_url' => 'https://old.test/wp-content/uploads/2026/05/missing-819x1024.jpg',
                    'canonical_url' => 'https://old.test/wp-content/uploads/2026/05/missing.jpg',
                ],
            ],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(1, $report['missing_media_files']);
        $this->assertSame($missingMediaId, $report['missing_media_files'][0]['media_id']);
    }

    public function test_audit_reports_localized_images_with_missing_media_url_mapping(): void
    {
        $media = $this->makeMediaFile('imports/wordpress/2026/05/orphan.jpg');
        $this->seedImportedPost(
            slug: 'with-orphan-media',
            title: 'Orphan Media',
            content: '<p>Body</p><img src="/storage/imports/wordpress/2026/05/orphan.jpg" alt="x">',
            mediaItems: [
                [
                    'id' => $media->id,
                    'title' => 'orphan.jpg',
                    'file_path' => 'imports/wordpress/2026/05/orphan.jpg',
                    'mime_type' => 'image/jpeg',
                    'source' => 'wordpress-rest',
                    'original_url' => 'https://old.test/wp-content/uploads/2026/05/orphan-300x200.jpg',
                    'canonical_url' => 'https://old.test/wp-content/uploads/2026/05/orphan.jpg',
                ],
            ],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['missing_media_files']);
        $this->assertCount(1, $report['missing_media_url_mappings']);
        $this->assertSame($media->id, $report['missing_media_url_mappings'][0]['media_id']);
    }

    public function test_audit_accepts_canonical_keyed_media_url_mapping(): void
    {
        $media = $this->makeMediaFile('imports/wordpress/2026/05/mapped.jpg');
        $canonicalUrl = 'https://old.test/wp-content/uploads/2026/05/mapped.jpg';
        $originalUrl = 'https://old.test/wp-content/uploads/2026/05/mapped-819x1024.jpg';

        ImportMapping::query()->create([
            'import_run_id' => null,
            'source_type' => 'wordpress-rest:media-url',
            'source_id' => sha1($canonicalUrl),
            'entity_type' => 'media_file',
            'entity_id' => $media->id,
            'checksum' => sha1($canonicalUrl),
            'meta_json' => [
                'canonical_url' => $canonicalUrl,
                'original_url' => $originalUrl,
            ],
        ]);

        $this->seedImportedPost(
            slug: 'mapped',
            title: 'Mapped',
            content: '<p>Body</p><img src="/storage/imports/wordpress/2026/05/mapped.jpg" alt="x">',
            mediaItems: [
                [
                    'id' => $media->id,
                    'title' => 'mapped.jpg',
                    'file_path' => 'imports/wordpress/2026/05/mapped.jpg',
                    'mime_type' => 'image/jpeg',
                    'source' => 'wordpress-rest',
                    'original_url' => $originalUrl,
                    'canonical_url' => $canonicalUrl,
                ],
            ],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['missing_media_files']);
        $this->assertCount(0, $report['missing_media_url_mappings']);
    }

    public function test_audit_reports_media_url_mapping_that_points_to_different_media_file(): void
    {
        $media = $this->makeMediaFile('imports/wordpress/2026/05/current.jpg');
        $otherMedia = $this->makeMediaFile('imports/wordpress/2026/05/other.jpg');
        $canonicalUrl = 'https://old.test/wp-content/uploads/2026/05/current.jpg';

        ImportMapping::query()->create([
            'import_run_id' => null,
            'source_type' => 'wordpress-rest:media-url',
            'source_id' => sha1($canonicalUrl),
            'entity_type' => 'media_file',
            'entity_id' => $otherMedia->id,
            'checksum' => sha1($canonicalUrl),
            'meta_json' => [
                'canonical_url' => $canonicalUrl,
            ],
        ]);

        $this->seedImportedPost(
            slug: 'wrong-media-mapping',
            title: 'Wrong Media Mapping',
            content: '<p>Body</p><img src="/storage/imports/wordpress/2026/05/current.jpg" alt="x">',
            mediaItems: [
                [
                    'id' => $media->id,
                    'title' => 'current.jpg',
                    'file_path' => 'imports/wordpress/2026/05/current.jpg',
                    'mime_type' => 'image/jpeg',
                    'source' => 'wordpress-rest',
                    'original_url' => $canonicalUrl,
                    'canonical_url' => $canonicalUrl,
                ],
            ],
        );

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['missing_media_files']);
        $this->assertCount(1, $report['missing_media_url_mappings']);
        $this->assertSame($media->id, $report['missing_media_url_mappings'][0]['media_id']);
    }

    public function test_audit_command_returns_failure_when_unresolved_in_scope_urls_remain(): void
    {
        $this->seedImportedPost(
            slug: 'unresolved',
            title: 'Unresolved',
            content: '<p>Body</p><img src="https://old.test/wp-content/uploads/2026/05/stuck.jpg" alt="x">',
            mediaItems: [],
        );

        $this->artisan('wordpress:audit-rest-import', ['baseUrl' => 'https://old.test'])
            ->assertFailed();
    }

    public function test_audit_command_returns_success_when_no_unresolved_urls_remain(): void
    {
        $this->seedImportedPost(
            slug: 'clean',
            title: 'Clean',
            content: '<p>Body</p><img src="/storage/imports/wordpress/2026/05/clean.jpg" alt="x">',
            mediaItems: [],
        );

        $this->artisan('wordpress:audit-rest-import', ['baseUrl' => 'https://old.test'])
            ->assertSuccessful();
    }

    public function test_audit_ignores_cms_posts_without_a_wordpress_rest_post_mapping(): void
    {
        // Manual CMS post with same in-scope URL — must not be audited.
        Post::query()->create([
            'title' => 'Manual Post',
            'slug' => 'manual-post',
            'content' => '<p>Body</p><img src="https://old.test/wp-content/uploads/2026/05/manual.jpg" alt="x">',
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'media_items' => [],
        ]);

        $report = (new ImportAudit('https://old.test'))->run();

        $this->assertSame(0, $report['posts_scanned']);
        $this->assertFalse($report['has_unresolved']);
        $this->assertCount(0, $report['unresolved']);
    }

    public function test_audit_command_description_documents_rehearsal_sequence(): void
    {
        // Description is wired on the class constant; assert via reflection
        // so we do not depend on test runner output buffering.
        $reflection = new \ReflectionClass(AuditWordPressRestImport::class);
        $defaultProperties = $reflection->getDefaultProperties();
        $description = (string) ($defaultProperties['description'] ?? '');

        $this->assertStringContainsString('wordpress:import-rest', $description);
        $this->assertStringContainsString('--only-type=post', $description);
        $this->assertStringContainsString('--dry-run', $description);
    }

    /**
     * @param  array<int, array<string, mixed>>  $mediaItems
     */
    private function seedImportedPost(string $slug, string $title, string $content, array $mediaItems): Post
    {
        $post = Post::query()->create([
            'title' => $title,
            'slug' => $slug,
            'excerpt' => '',
            'content' => $content,
            'post_type' => 'post',
            'type_category' => 'berita',
            'status' => 'published',
            'media_items' => $mediaItems,
            'categories_json' => [],
            'tags_json' => [],
        ]);

        ImportMapping::query()->create([
            'import_run_id' => ImportRun::query()->create([
                'source_type' => 'wordpress-rest',
                'source_path' => 'https://old.test',
                'status' => 'success',
                'started_at' => now(),
                'finished_at' => now(),
            ])->id,
            'source_type' => 'wordpress-rest:post',
            'source_id' => (string) random_int(1000, 9999),
            'entity_type' => 'post',
            'entity_id' => $post->id,
            'checksum' => Str::random(40),
            'meta_json' => [
                'source_url' => "https://old.test/{$slug}/",
                'slug' => $slug,
            ],
        ]);

        return $post->fresh();
    }

    private function makeMediaFile(string $path): MediaFile
    {
        return MediaFile::query()->create([
            'filename' => basename($path),
            'original_name' => basename($path),
            'mime_type' => 'image/jpeg',
            'size' => 1024,
            'disk' => 'public',
            'path' => $path,
            'alt_text' => '',
            'description' => 'audit-test',
        ]);
    }
}
