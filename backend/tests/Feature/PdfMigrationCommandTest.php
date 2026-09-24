<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\MediaFile;
use App\Models\Post;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PdfMigrationCommandTest extends TestCase
{
    use RefreshDatabase;

    private const PDF_A = "%PDF-1.7\nfixture A\n%%EOF";

    private const PDF_B = "%PDF-1.7\nfixture B\n%%EOF";

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('local');
    }

    public function test_default_dry_run_inventories_pdf_magic_mime_aliases_duplicates_and_unindexed_files_without_writes(): void
    {
        $indexedPath = 'media/misleading.bin';
        $unindexedPath = 'attachments/unindexed.pdf';
        $duplicatePath = 'media/duplicate.pdf';
        $unverifiedPath = 'media/fake.pdf';

        Storage::disk('public')->put($indexedPath, self::PDF_A);
        Storage::disk('public')->put($unindexedPath, self::PDF_B);
        Storage::disk('public')->put($duplicatePath, self::PDF_B);
        Storage::disk('public')->put($unverifiedPath, '<html>not pdf</html>');
        $this->publicMediaFile($indexedPath, 'image/jpeg');

        $aliasRoot = $this->makeAliasRoot();
        Storage::disk('pdf_alias')->put($indexedPath, self::PDF_A);

        $this->artisan('media:migrate-legacy-pdfs', ['--web-root' => [$aliasRoot]])
            ->expectsOutputToContain('"mode": "dry-run"')
            ->expectsOutputToContain('"classification": "verified_indexed_pdf"')
            ->expectsOutputToContain('"classification": "unindexed_pdf"')
            ->expectsOutputToContain('"classification": "unverified_pdf"')
            ->expectsOutputToContain('duplicate_groups')
            ->assertExitCode(0);

        Storage::disk('public')->assertExists($indexedPath);
        Storage::disk('public')->assertExists($unindexedPath);
        Storage::disk('public')->assertExists($duplicatePath);
        Storage::disk('pdf_alias')->assertExists($indexedPath);
        Storage::disk('local')->assertDirectoryEmpty('/');
        Storage::disk('local')->assertMissing('.pdf-migration-journal.json');
    }

    public function test_apply_migrates_indexed_pdfs_preserves_logical_urls_and_aliases_and_is_idempotent(): void
    {
        $indexedPath = 'media/report.pdf';
        $misleadingPath = 'media/misleading.bin';
        Storage::disk('public')->put($indexedPath, self::PDF_A);
        Storage::disk('public')->put($misleadingPath, self::PDF_B);
        $file = $this->publicMediaFile($indexedPath, 'application/pdf');
        $misleading = $this->publicMediaFile($misleadingPath, 'image/jpeg');

        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/'.$indexedPath.'">Report</a> '
                .'<a href="/storage/'.$misleadingPath.'">Legacy report</a></p>',
        ]);

        $aliasRoot = $this->makeAliasRoot();
        Storage::disk('pdf_alias')->put($indexedPath, self::PDF_A);
        $options = $this->applyOptions([$aliasRoot]);

        $this->artisan('media:migrate-legacy-pdfs', $options)
            ->expectsOutputToContain('"mode": "apply"')
            ->expectsOutputToContain('"completed": 2')
            ->assertExitCode(0);

        $this->assertSame('local', $file->fresh()->disk);
        $this->assertSame('local', $misleading->fresh()->disk);
        $this->assertSame('application/pdf', $misleading->fresh()->mime_type);
        Storage::disk('local')->assertExists($indexedPath);
        Storage::disk('local')->assertExists($misleadingPath);
        Storage::disk('public')->assertMissing($indexedPath);
        Storage::disk('public')->assertMissing($misleadingPath);
        Storage::disk('pdf_alias')->assertMissing($indexedPath);

        $normalRead = $this->get('/storage/'.$indexedPath);
        $normalRead->assertOk();
        $this->assertSame(self::PDF_A, $normalRead->streamedContent() ?? $normalRead->getContent());

        $misleadingExtensionRead = $this->get('/storage/'.$misleadingPath);
        $misleadingExtensionRead->assertOk();
        $this->assertSame(self::PDF_B, $misleadingExtensionRead->streamedContent() ?? $misleadingExtensionRead->getContent());

        $this->artisan('media:migrate-legacy-pdfs', $options)->assertExitCode(0);
        $this->assertSame(self::PDF_A, Storage::disk('local')->get($indexedPath));
        $this->assertSame(self::PDF_B, Storage::disk('local')->get($misleadingPath));
        Storage::disk('public')->assertMissing($indexedPath);
    }

    public function test_unindexed_and_unroutable_verified_pdfs_are_quarantined_privately(): void
    {
        $legacyPath = 'imports/wordpress/2026/07/unindexed.bin';
        Storage::disk('public')->put($legacyPath, self::PDF_A);

        $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
            ->expectsOutputToContain('"classification": "unindexed_pdf"')
            ->expectsOutputToContain('quarantine/legacy-pdfs')
            ->assertExitCode(0);

        Storage::disk('public')->assertMissing($legacyPath);
        $privateFiles = Storage::disk('local')->allFiles();
        $quarantined = array_values(array_filter(
            $privateFiles,
            static fn (string $path): bool => str_starts_with($path, 'quarantine/legacy-pdfs/'),
        ));
        $this->assertCount(1, $quarantined);
        $this->assertSame(self::PDF_A, Storage::disk('local')->get($quarantined[0]));
        $this->assertSame(0, MediaFile::query()->count());

        $this->get('/storage/'.$legacyPath)->assertBadRequest();
    }

    public function test_apply_refuses_a_private_destination_collision_without_overwriting_either_copy(): void
    {
        $path = 'media/collision.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        Storage::disk('local')->put($path, self::PDF_B);
        $file = $this->publicMediaFile($path, 'application/pdf');

        $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
            ->expectsOutputToContain('collision')
            ->assertExitCode(1);

        Storage::disk('public')->assertExists($path);
        Storage::disk('local')->assertExists($path);
        $this->assertSame(self::PDF_A, Storage::disk('public')->get($path));
        $this->assertSame(self::PDF_B, Storage::disk('local')->get($path));
        $this->assertSame('public', $file->fresh()->disk);
        Storage::disk('local')->assertMissing('.pdf-migration-journal.json');
    }

    public function test_apply_resumes_after_copy_before_database_update_without_losing_public_source(): void
    {
        $path = 'attachments/resume.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        $file = $this->publicMediaFile($path, 'application/pdf');
        Post::factory()->create([
            'status' => 'published',
            'post_type' => 'post',
            'published_at' => now()->subDay(),
            'content' => '<p><a href="/storage/'.$path.'">Report</a></p>',
        ]);

        $failOnce = true;
        MediaFile::updating(function () use (&$failOnce): bool {
            if ($failOnce) {
                $failOnce = false;
                throw new \RuntimeException('simulated interruption after private copy');
            }

            return true;
        });

        $options = $this->applyOptions();
        $this->artisan('media:migrate-legacy-pdfs', $options)
            ->expectsOutputToContain('simulated interruption after private copy')
            ->assertExitCode(1);

        Storage::disk('local')->assertExists($path);
        Storage::disk('public')->assertExists($path);
        $this->assertSame('public', $file->fresh()->disk);
        $journal = json_decode(Storage::disk('local')->get('.pdf-migration-journal.json'), true);
        $this->assertContains('copied', array_column($journal['entries'], 'status'));

        $this->artisan('media:migrate-legacy-pdfs', $options)->assertExitCode(0);

        Storage::disk('local')->assertExists($path);
        Storage::disk('public')->assertMissing($path);
        $this->assertSame('local', $file->fresh()->disk);
        $this->assertSame(self::PDF_A, Storage::disk('local')->get($path));
    }

    public function test_symlinked_pdf_escaping_the_web_root_blocks_apply_without_touching_bytes(): void
    {
        $outsideDirectory = $this->makeTempDirectory('pdf-outside');
        $outsideFile = $outsideDirectory.'/outside.pdf';
        file_put_contents($outsideFile, self::PDF_A);

        $root = $this->makeTempDirectory('pdf-web-root');
        Storage::disk('public')->put('media/clean.pdf', self::PDF_B);
        $this->publicMediaFile('media/clean.pdf', 'application/pdf');

        try {
            symlink($outsideFile, $root.'/escaped.pdf');

            $this->artisan('media:migrate-legacy-pdfs', [
                '--web-root' => [$root],
            ])
                ->expectsOutputToContain('symlink_escape')
                ->assertExitCode(1);

            $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions([$root]))
                ->expectsOutputToContain('symlink_escape')
                ->assertExitCode(1);

            // The blocker vetoes apply: no bytes move, nothing is quarantined.
            Storage::disk('public')->assertExists('media/clean.pdf');
            Storage::disk('local')->assertDirectoryEmpty('/');
            $this->assertSame(self::PDF_A, file_get_contents($outsideFile));
        } finally {
            @unlink($root.'/escaped.pdf');
            @unlink($outsideFile);
            @rmdir($root);
            @rmdir($outsideDirectory);
        }
    }

    public function test_symlinked_journal_is_refused_before_any_mutation(): void
    {
        $path = 'attachments/journal-guard.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        $this->publicMediaFile($path, 'application/pdf');

        $outsideDirectory = $this->makeTempDirectory('pdf-journal');
        $outsideJournal = $outsideDirectory.'/journal.json';

        try {
            file_put_contents($outsideJournal, '{"version":1,"entries":[]}');
            symlink($outsideJournal, Storage::disk('local')->path('').'/.pdf-migration-journal.json');

            $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
                ->expectsOutputToContain('journal')
                ->assertExitCode(1);

            Storage::disk('public')->assertExists($path);
            Storage::disk('local')->assertMissing('attachments/journal-guard.pdf');
            $this->assertSame('{"version":1,"entries":[]}', file_get_contents($outsideJournal));
        } finally {
            @unlink(Storage::disk('local')->path('').'/.pdf-migration-journal.json');
            @unlink($outsideJournal);
            @rmdir($outsideDirectory);
        }
    }

    private function makeTempDirectory(string $prefix): string
    {
        $directory = sys_get_temp_dir().'/'.$prefix.'-'.bin2hex(random_bytes(6));
        if (! mkdir($directory, 0750)) {
            $this->fail("Unable to create temporary directory {$directory}.");
        }

        return $directory;
    }

    private function publicMediaFile(string $path, string $mimeType): MediaFile
    {
        return MediaFile::factory()->create([
            'filename' => basename($path),
            'original_name' => basename($path),
            'mime_type' => $mimeType,
            'size' => 24,
            'disk' => 'public',
            'path' => $path,
        ]);
    }

    public function test_path_with_conflicting_records_is_refused_without_moving_bytes(): void
    {
        $path = 'media/conflict.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        $first = $this->publicMediaFile($path, 'application/pdf');
        $second = $this->publicMediaFile($path, 'image/jpeg');

        $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
            ->expectsOutputToContain('conflicting MediaFile records')
            ->assertExitCode(1);

        Storage::disk('public')->assertExists($path);
        Storage::disk('local')->assertDirectoryEmpty('/');
        $this->assertSame('public', $first->fresh()->disk);
        $this->assertSame('public', $second->fresh()->disk);
    }

    public function test_apply_restores_a_missing_private_copy_for_a_local_record(): void
    {
        $path = 'media/recover.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        // The row claims private bytes that are currently missing from the
        // private disk — the public copy at the same relative path is the
        // only surviving copy and must be relocated back onto the record.
        $file = MediaFile::factory()->create([
            'disk' => 'local',
            'path' => $path,
            'mime_type' => 'application/pdf',
        ]);

        $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
            ->assertExitCode(0);

        $this->assertSame('local', $file->fresh()->disk);
        $this->assertSame($path, $file->fresh()->path);
        Storage::disk('local')->assertExists($path);
        $this->assertSame(self::PDF_A, Storage::disk('local')->get($path));
        Storage::disk('public')->assertMissing($path);
    }

    public function test_private_copy_is_not_lost_to_a_concurrent_creator(): void
    {
        $path = 'media/race.pdf';
        Storage::disk('public')->put($path, self::PDF_A);
        $this->publicMediaFile($path, 'application/pdf');
        Storage::disk('local')->put($path, self::PDF_B);

        // Same collision contract as the destination-collision case: the
        // exclusive create must refuse instead of overwriting the existing
        // private bytes.
        $this->artisan('media:migrate-legacy-pdfs', $this->applyOptions())
            ->assertExitCode(1);

        $this->assertSame(self::PDF_B, Storage::disk('local')->get($path));
        Storage::disk('public')->assertExists($path);
    }

    private function makeAliasRoot(): string
    {
        config(['filesystems.disks.pdf_alias' => [
            'driver' => 'local',
            'root' => storage_path('framework/testing/disks/pdf_alias'),
            'throw' => false,
            'report' => false,
        ]]);
        Storage::fake('pdf_alias');

        return Storage::disk('pdf_alias')->path('');
    }

    /** @param list<string> $webRoots */
    public function test_include_path_scopes_apply_to_the_named_prefix_only(): void
    {
        $scopedPath = 'media/fixtures/scoped.pdf';
        $otherPath = 'media/production.pdf';
        Storage::disk('public')->put($scopedPath, self::PDF_A);
        Storage::disk('public')->put($otherPath, self::PDF_B);
        $scoped = $this->publicMediaFile($scopedPath, 'application/pdf');
        $other = $this->publicMediaFile($otherPath, 'application/pdf');

        $options = $this->applyOptions();
        $options['--include-path'] = ['media/fixtures'];

        $this->artisan('media:migrate-legacy-pdfs', $options)
            ->assertExitCode(0);

        // The scoped item migrated; the out-of-scope production copy is
        // untouched and never removed (rehearsal scoping).
        Storage::disk('public')->assertMissing($scopedPath);
        Storage::disk('local')->assertExists($scopedPath);
        $this->assertSame('local', $scoped->fresh()->disk);
        Storage::disk('public')->assertExists($otherPath);
        $this->assertSame(self::PDF_B, Storage::disk('public')->get($otherPath));
        $this->assertSame('public', $other->fresh()->disk);
    }

    public function test_include_path_rejects_absolute_or_traversal_prefixes(): void
    {
        foreach (['/absolute', '../escape'] as $badPrefix) {
            $options = $this->applyOptions();
            $options['--include-path'] = [$badPrefix];

            $this->artisan('media:migrate-legacy-pdfs', $options)
                ->expectsOutputToContain('--include-path')
                ->assertExitCode(1);
        }
    }

    private function applyOptions(array $webRoots = []): array
    {
        $options = [
            '--apply' => true,
            '--deny-gate-verified' => true,
            '--operator-approved' => true,
        ];

        if ($webRoots !== []) {
            $options['--web-root'] = $webRoots;
        }

        return $options;
    }
}
