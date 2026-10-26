<?php

namespace Tests\Feature;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class HomepageSlideSchemaTest extends TestCase
{
    use RefreshDatabase;

    public function test_homepage_slides_table_has_the_feature_contract_columns(): void
    {
        $this->assertTrue(Schema::hasTable('homepage_slides'));
        $this->assertTrue(Schema::hasColumns('homepage_slides', [
            'id',
            'media_file_id',
            'image_alt',
            'title',
            'description',
            'button_label',
            'button_url',
            'sort_order',
            'is_active',
            'created_at',
            'updated_at',
        ]));
    }

    public function test_factory_creates_an_inactive_slide_with_zero_sort_order(): void
    {
        $slide = HomepageSlide::factory()->create();

        $this->assertFalse($slide->is_active);
        $this->assertSame(0, $slide->sort_order);
        $this->assertNotNull($slide->media_file_id);
        $this->assertInstanceOf(MediaFile::class, $slide->mediaFile);
        $this->assertNotNull($slide->image_alt);
        $this->assertNotNull($slide->title);
        $this->assertNotNull($slide->description);
    }

    public function test_slide_survives_hard_deletion_of_its_media_file(): void
    {
        $slide = HomepageSlide::factory()->create();

        $slide->mediaFile->forceDelete();

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slide->id,
            'media_file_id' => null,
        ]);
        $this->assertNull($slide->fresh()->mediaFile);
    }

    public function test_sort_order_orders_slide_queries_ascending_by_sort_order_then_id(): void
    {
        // Insert out of order on purpose: the default global scope must not
        // silently depend on insertion order.
        $later = HomepageSlide::factory()->create(['sort_order' => 10]);
        $first = HomepageSlide::factory()->create(['sort_order' => 0]);
        $tied = HomepageSlide::factory()->create(['sort_order' => 10]);

        $this->assertSame(
            [$first->id, $later->id, $tied->id],
            HomepageSlide::query()->pluck('id')->all(),
        );
    }
}
