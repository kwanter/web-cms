<?php

namespace Tests\Feature;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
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

    public function test_migration_rollback_and_reapply_preserve_unrelated_tables(): void
    {
        $originalConnection = DB::getDefaultConnection();
        $testConnection = 'homepage_slide_migration_test';
        config([
            'database.connections.'.$testConnection => [
                'driver' => 'sqlite',
                'database' => ':memory:',
                'prefix' => '',
                'foreign_key_constraints' => true,
            ],
        ]);
        DB::purge($testConnection);
        DB::setDefaultConnection($testConnection);

        try {
            Schema::create('media_files', function (Blueprint $table): void {
                $table->id();
            });
            Schema::create('unrelated_records', function (Blueprint $table): void {
                $table->id();
                $table->string('label');
            });
            DB::table('unrelated_records')->insert(['label' => 'preserve me']);

            $migration = require database_path('migrations/2026_10_26_000001_create_homepage_slides_table.php');
            if (! $migration instanceof Migration) {
                self::fail('Expected the homepage slide migration instance.');
            }

            $migration->up();
            $this->assertTrue(Schema::hasTable('homepage_slides'));

            $migration->down();
            $this->assertFalse(Schema::hasTable('homepage_slides'));
            $this->assertTrue(Schema::hasTable('media_files'));
            $this->assertSame('preserve me', DB::table('unrelated_records')->value('label'));

            $migration->up();
            $this->assertTrue(Schema::hasTable('homepage_slides'));
            $this->assertSame('preserve me', DB::table('unrelated_records')->value('label'));

            $migration->down();
        } finally {
            DB::setDefaultConnection($originalConnection);
            DB::purge($testConnection);
        }
    }

    public function test_slide_content_fields_survive_database_reload(): void
    {
        $slide = HomepageSlide::factory()->create([
            'image_alt' => 'Court entrance',
            'title' => 'Visitor information',
            'description' => 'The service desk opens at 8 AM.',
            'button_label' => 'Read notice',
            'button_url' => '/notices/visitor-information',
        ]);

        $persistedSlide = HomepageSlide::query()->findOrFail($slide->getKey());

        $this->assertSame('Court entrance', $persistedSlide->image_alt);
        $this->assertSame('Visitor information', $persistedSlide->title);
        $this->assertSame('The service desk opens at 8 AM.', $persistedSlide->description);
        $this->assertSame('Read notice', $persistedSlide->button_label);
        $this->assertSame('/notices/visitor-information', $persistedSlide->button_url);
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
