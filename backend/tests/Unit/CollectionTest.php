<?php

namespace Tests\Unit;

use App\Models\Collection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CollectionTest extends TestCase
{
    use RefreshDatabase;

    public function test_collection_can_be_created(): void
    {
        $collection = Collection::factory()->create();

        $this->assertNotNull($collection);
        $this->assertNotEmpty($collection->name);
        $this->assertNotEmpty($collection->slug);
    }

    public function test_collection_has_fillable_fields(): void
    {
        $collection = Collection::factory()->create([
            'name' => 'Test Collection',
            'slug' => 'test-collection',
            'description' => 'Test description',
        ]);

        $this->assertEquals('Test Collection', $collection->name);
        $this->assertEquals('test-collection', $collection->slug);
        $this->assertEquals('Test description', $collection->description);
    }
}
