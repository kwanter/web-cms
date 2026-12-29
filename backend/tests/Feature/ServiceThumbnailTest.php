<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Application;
use App\Models\User;
use App\Services\HomepageService;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

final class ServiceThumbnailTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    public function test_only_homepage_tiles_use_generated_webp_without_changing_the_original(): void
    {
        $disk = Storage::fake('public');
        $path = 'applications/banners/service.png';
        $thumbnail = $path.'.tile.webp';
        $png = UploadedFile::fake()->image('service.png', 1536, 768)->get();
        $disk->put($path, $png);
        $service = Application::factory()->create(['location' => 'homepage', 'banner_path' => $path]);
        $disk->put('applications/banners/sidebar.png', $png);
        Application::factory()->create(['location' => 'sidebar', 'banner_path' => 'applications/banners/sidebar.png']);

        $hero = app(HomepageService::class)->heroSection(collect());
        $this->assertSame($path, $hero['quick_links']->first()->banner_path);
        $disk->assertMissing($thumbnail);

        $this->artisan('media:service-thumbnails')->assertSuccessful();
        $disk->assertMissing('applications/banners/sidebar.png.tile.webp');
        $webp = $disk->get($thumbnail);
        $this->assertNotNull($webp);
        $this->assertSame([768, 384, IMAGETYPE_WEBP], array_slice(getimagesizefromstring($webp), 0, 3));
        $this->assertLessThan(strlen($png), strlen($webp));
        $this->assertSame($png, $disk->get($path));
        $this->assertSame($path, $service->refresh()->banner_path);
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('hero.quick_links.0.banner_path', $thumbnail);
        $this->signedGetJson('/api/v1/public/applications?location=homepage')->assertOk()->assertJsonPath('data.0.banner_path', $path);

        touch($disk->path($thumbnail), 1000);
        $this->artisan('media:service-thumbnails')->assertSuccessful();
        $this->assertSame(1000, $disk->lastModified($thumbnail));

        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->deleteJson('/api/v1/admin/applications/'.$service->id)->assertNoContent();
        $disk->assertMissing([$path, $thumbnail]);
    }

    public function test_replacing_a_banner_retires_its_thumbnail_and_uses_the_new_original_until_the_next_run(): void
    {
        $disk = Storage::fake('public');
        $path = 'applications/banners/old.png';
        $disk->put($path, UploadedFile::fake()->image('old.png', 1536, 768)->get());
        $service = Application::factory()->create(['location' => 'homepage', 'banner_path' => $path]);
        $this->artisan('media:service-thumbnails')->assertSuccessful();
        $disk->assertExists($path.'.tile.webp');

        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum')
            ->putJson('/api/v1/admin/applications/'.$service->id, ['banner' => UploadedFile::fake()->image('new.png', 1200, 600)])
            ->assertOk();
        $disk->assertMissing([$path, $path.'.tile.webp']);
        $newPath = $service->refresh()->banner_path;
        $disk->assertExists($newPath);
        $this->assertSame($newPath, app(HomepageService::class)->heroSection(collect())['quick_links']->first()->banner_path);
        $this->artisan('media:service-thumbnails')->assertSuccessful();
        $disk->assertExists($newPath.'.tile.webp');
    }

    public function test_unusable_or_unmanaged_images_keep_their_original_paths(): void
    {
        $disk = Storage::fake('public');
        $disk->put('applications/banners/bad.png', 'not an image');
        $disk->put('applications/banners/small.png', UploadedFile::fake()->image('small.png', 80, 40)->get());
        $paths = ['applications/banners/bad.png', 'applications/banners/missing.png', 'applications/banners/small.png', 'https://example.org/banner.png', null];
        foreach ($paths as $order => $path) {
            Application::factory()->create(['location' => 'homepage', 'banner_path' => $path, 'sort_order' => $order]);
        }

        $this->artisan('media:service-thumbnails')->assertSuccessful();
        $this->assertSame($paths, app(HomepageService::class)->heroSection(collect())['quick_links']->pluck('banner_path')->all());
        $this->assertCount(2, $disk->allFiles());
    }

    public function test_thumbnail_generation_runs_on_the_hour_on_cpanel(): void
    {
        $this->artisan('schedule:list')->assertSuccessful();
        $events = collect(app(Schedule::class)->events())->filter(fn ($event) => $event->description === 'media:service-thumbnails'
            || str_contains((string) $event->command, 'media:service-thumbnails'));
        $this->assertCount(1, $events);
        $this->assertSame('0 * * * *', $events->first()->expression);
    }
}
