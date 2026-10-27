<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\Collection;
use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Models\Post;
use App\Support\Media\MediaUsageResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class HomepageSlideMediaLifecycleTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
    }

    public function test_active_and_inactive_slide_references_add_to_existing_counts(): void
    {
        $file = $this->image();
        Post::factory()->create(['media_items' => [['id' => $file->id]]]);
        $collection = Collection::factory()->create();
        $file->collections()->attach($collection->id);
        $resolver = app(MediaUsageResolver::class);
        $this->assertSame(2, $resolver->totalReferences($file));
        HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => true]);
        HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => false]);
        $this->assertSame(4, $resolver->totalReferences($file));
        $this->assertSame(4, $file->usage_count);
        $this->assertTrue($file->is_used);
        $this->assertFalse($resolver->isSafeToDelete($file));
        $this->assertCount(1, $resolver->referencingPosts($file->id));
        $this->assertCount(1, $resolver->referencingCollections($file));
    }

    public function test_batched_usage_includes_slide_only_files_in_one_slide_query(): void
    {
        $files = MediaFile::factory()->count(5)->create();
        foreach ($files->take(4) as $file) {
            HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => false]);
        }
        DB::enableQueryLog();
        DB::flushQueryLog();
        try {
            $used = app(MediaUsageResolver::class)->usedMediaFileIds($files->modelKeys());
            $queries = collect(DB::getQueryLog())->filter(fn (array $query): bool => str_contains($query['query'], 'homepage_slides'));
            $this->assertEqualsCanonicalizing($files->take(4)->modelKeys(), array_keys($used));
            $this->assertCount(1, $queries, 'Slide usage must be queried once for the whole batch.');
        } finally {
            DB::disableQueryLog();
        }
    }

    public function test_exceptional_soft_delete_restore_and_hard_delete_refresh_warmed_homepage(): void
    {
        $file = $this->image();
        $slide = HomepageSlide::factory()->create(['media_file_id' => $file->id, 'is_active' => true]);
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('homepage_slider.items.0.id', $slide->id);
        // Deliberately bypass protected admin routes to exercise exceptional
        // model lifecycle events without weakening their deletion guards.
        $file->delete();
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('homepage_slider.items', []);
        $file->restore();
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('homepage_slider.items.0.id', $slide->id);
        $file->forceDelete();
        $this->assertDatabaseHas('homepage_slides', ['id' => $slide->id, 'media_file_id' => null]);
        $this->signedGetJson('/api/v1/public/homepage')->assertOk()->assertJsonPath('homepage_slider.items', []);
        Storage::disk('public')->assertExists($file->path);
    }

    private function image(): MediaFile
    {
        $file = MediaFile::factory()->create(['disk' => 'public', 'path' => 'slides/lifecycle.jpg', 'mime_type' => 'image/jpeg']);
        Storage::disk('public')->put($file->path, 'fixture jpeg bytes');

        return $file;
    }
}
