<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\Category;
use App\Models\PostMedia;
use App\Models\RssItem;
use App\Models\SippSchedule;
use App\Models\Tag;
use App\Models\VisitorStat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ModelFactoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_factories_persist_valid_records(): void
    {
        $category = Category::factory()->create();
        $this->assertDatabaseHas('categories', ['id' => $category->id, 'name' => $category->name]);

        $tag = Tag::factory()->create();
        $this->assertDatabaseHas('tags', ['id' => $tag->id, 'name' => $tag->name]);

        $postMedia = PostMedia::factory()->create();
        $this->assertDatabaseHas('post_media', ['id' => $postMedia->id]);

        $rssItem = RssItem::factory()->create();
        $this->assertDatabaseHas('rss_items', ['id' => $rssItem->id, 'guid' => $rssItem->guid]);

        $schedule = SippSchedule::factory()->create();
        $this->assertDatabaseHas('sipp_schedules', ['id' => $schedule->id]);

        $stat = VisitorStat::factory()->create();
        $this->assertDatabaseHas('visitor_stats', ['id' => $stat->id]);
    }
}
