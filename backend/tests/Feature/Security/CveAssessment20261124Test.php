<?php

declare(strict_types=1);

namespace Tests\Feature\Security;

use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Livewire\Features\SupportFileUploads\FileUploadConfiguration;
use Livewire\Features\SupportFileUploads\FileUploadController;
use Livewire\Features\SupportFileUploads\TemporaryUploadedFile;
use Tests\TestCase;

class CveAssessment20261124Test extends TestCase
{
    public function test_livewire_temporary_uploads_stay_off_the_public_disk(): void
    {
        config(['filesystems.default' => 'public']);
        Storage::fake('local');
        Storage::fake('public');

        $originalEnv = $this->app['env'];
        $this->app['env'] = 'production';

        try {
            $disk = FileUploadConfiguration::disk();
            $this->assertSame('local', $disk);

            (new FileUploadController)->validateAndStore(
                [UploadedFile::fake()->image('hero.png')],
                $disk,
            );
        } finally {
            $this->app['env'] = $originalEnv;
        }

        $this->assertCount(1, Storage::disk('local')->files(FileUploadConfiguration::path()));
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_livewire_temporary_upload_names_drop_the_client_extension(): void
    {
        $name = TemporaryUploadedFile::generateHashNameWithOriginalNameEmbedded(
            UploadedFile::fake()->create('shell.php', 1, 'image/png'),
        );

        $this->assertStringEndsWith('.bin', $name);
    }

    public function test_livewire_override_keeps_the_package_upload_defaults(): void
    {
        $this->assertNotEmpty(config('livewire.temporary_file_upload.preview_mimes'));
        $this->assertSame(5, config('livewire.temporary_file_upload.max_upload_time'));
        $this->assertTrue(config('livewire.temporary_file_upload.cleanup'));
    }

    public function test_signed_url_expiry_rejects_non_scalar_expires(): void
    {
        $this->assertFalse(URL::signatureHasNotExpired(Request::create('/preview?expires[]=1')));
        $this->assertFalse(URL::signatureHasNotExpired(Request::create('/preview?expires[0]=9999999999')));
    }

    public function test_signed_url_expiry_keeps_scalar_behavior(): void
    {
        $future = now()->addHour()->getTimestamp();
        $past = now()->subHour()->getTimestamp();

        $this->assertTrue(URL::signatureHasNotExpired(Request::create("/preview?expires={$future}")));
        $this->assertFalse(URL::signatureHasNotExpired(Request::create("/preview?expires={$past}")));
    }
}
