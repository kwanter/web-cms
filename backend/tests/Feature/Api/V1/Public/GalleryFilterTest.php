<?php

namespace Tests\Feature\Api\V1\Public;

use App\Models\GalleryItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

/**
 * The gallery is a mixed collection, so its tabs must narrow the collection
 * itself. Filtering a page slice made "Belum ada foto dalam galeri." mean
 * "no photos on this page", and made the tab counts depend on which page the
 * reader happened to be on.
 */
class GalleryFilterTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private function seedMixedCollection(int $photos, int $videos): void
    {
        GalleryItem::factory()->count($photos)->create([
            'media_type' => 'image',
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);

        GalleryItem::factory()->count($videos)->create([
            'media_type' => 'video_upload',
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);
    }

    public function test_type_photo_returns_only_images(): void
    {
        $this->seedMixedCollection(photos: 2, videos: 3);

        $response = $this->signedGetJson('/api/v1/public/gallery?type=photo');

        $response->assertOk();
        $this->assertSame(['image'], array_values(array_unique(
            array_column($response->json('data'), 'media_type'),
        )));
        $this->assertSame(2, $response->json('total'));
    }

    public function test_type_video_covers_uploads_and_embeds(): void
    {
        $this->seedMixedCollection(photos: 1, videos: 1);
        GalleryItem::factory()->create([
            'media_type' => 'youtube_embed',
            'is_active' => true,
            'published_at' => now()->subDay(),
        ]);

        $response = $this->signedGetJson('/api/v1/public/gallery?type=video');

        $response->assertOk();
        $types = array_column($response->json('data'), 'media_type');
        sort($types);
        $this->assertSame(['video_upload', 'youtube_embed'], $types);
        $this->assertSame(2, $response->json('total'));
    }

    public function test_counts_describe_the_whole_collection_not_the_page(): void
    {
        $this->seedMixedCollection(photos: 13, videos: 1);

        // Page 1 of the unfiltered gallery holds 12 of 14 items, and the
        // photo/video split of that slice would be 11/1 — the counts must not
        // report that.
        $response = $this->signedGetJson('/api/v1/public/gallery');

        $response->assertOk();
        $this->assertSame(['all' => 14, 'photo' => 13, 'video' => 1], $response->json('counts'));
    }

    public function test_filtering_happens_before_pagination(): void
    {
        $this->seedMixedCollection(photos: 13, videos: 1);

        $photos = $this->signedGetJson('/api/v1/public/gallery?type=photo');
        $this->assertSame(2, $photos->json('last_page'));
        $this->assertSame(13, $photos->json('total'));

        $videos = $this->signedGetJson('/api/v1/public/gallery?type=video');
        $this->assertSame(1, $videos->json('last_page'));
        $this->assertCount(1, $videos->json('data'));
    }

    public function test_an_unknown_type_falls_back_to_the_whole_collection(): void
    {
        $this->seedMixedCollection(photos: 1, videos: 1);

        $response = $this->signedGetJson('/api/v1/public/gallery?type=audio');

        $response->assertOk();
        $this->assertSame(2, $response->json('total'));
    }

    public function test_each_type_is_cached_separately(): void
    {
        $this->seedMixedCollection(photos: 1, videos: 1);

        // The unfiltered read warms the cache first; a type that reused that
        // entry would come back with both items.
        $this->signedGetJson('/api/v1/public/gallery')->assertJsonPath('total', 2);
        $this->signedGetJson('/api/v1/public/gallery?type=photo')->assertJsonPath('total', 1);
        $this->signedGetJson('/api/v1/public/gallery?type=video')->assertJsonPath('total', 1);
    }

    public function test_counts_all_matches_the_unfiltered_total(): void
    {
        $this->seedMixedCollection(photos: 13, videos: 3);

        $all = $this->signedGetJson('/api/v1/public/gallery');

        $this->assertSame($all->json('total'), $all->json('counts.all'));
    }

    public function test_each_tabs_badge_equals_what_paging_through_it_yields(): void
    {
        $this->seedMixedCollection(photos: 13, videos: 3);

        foreach (['photo', 'video'] as $type) {
            $response = $this->signedGetJson("/api/v1/public/gallery?type={$type}");

            $this->assertSame(
                $response->json("counts.{$type}"),
                $response->json('total'),
                "The {$type} badge must equal the number of items that tab can page through.",
            );
        }
    }

    public function test_unpublished_and_inactive_items_stay_out_of_counts(): void
    {
        $this->seedMixedCollection(photos: 2, videos: 1);
        GalleryItem::factory()->create([
            'media_type' => 'image',
            'is_active' => false,
            'published_at' => now()->subDay(),
        ]);
        GalleryItem::factory()->create([
            'media_type' => 'image',
            'is_active' => true,
            'published_at' => now()->addDay(),
        ]);

        $response = $this->signedGetJson('/api/v1/public/gallery?type=photo');

        $response->assertOk();
        $this->assertSame(2, $response->json('total'));
        $this->assertSame(['all' => 3, 'photo' => 2, 'video' => 1], $response->json('counts'));
    }
}
