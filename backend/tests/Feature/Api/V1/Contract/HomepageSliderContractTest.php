<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Models\Setting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\Concerns\SignsApiRequests;
use Tests\TestCase;

class HomepageSliderContractTest extends TestCase
{
    use RefreshDatabase;
    use SignsApiRequests;

    private User $admin;

    private const HOMEPAGE_ENDPOINT = '/api/v1/public/homepage';

    private const ADMIN_ENDPOINT = '/api/v1/admin/homepage-slides';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        config([
            'app.api_signature_skip' => false,
            'app.api_shared_secret' => 'testapikey',
        ]);
        $this->admin = User::factory()->create(['role' => 'admin_it']);
    }

    public function test_signed_homepage_returns_empty_slider_and_default_playback_settings(): void
    {
        $this->assertDatabaseMissing('settings', ['key' => 'homepage_slider_autoplay']);
        $this->assertDatabaseMissing('settings', ['key' => 'homepage_slider_interval_ms']);

        $payload = $this->signedGetJson(self::HOMEPAGE_ENDPOINT)
            ->assertOk()
            ->json();

        $this->assertSame([
            'autoplay' => false,
            'interval_ms' => 6000,
            'items' => [],
        ], $payload['homepage_slider']);
    }

    public function test_signed_homepage_uses_public_playback_setting_values(): void
    {
        Setting::query()->create([
            'group' => 'homepage_slider',
            'key' => 'homepage_slider_autoplay',
            'value' => json_encode(true),
            'is_public' => true,
        ]);
        Setting::query()->create([
            'group' => 'homepage_slider',
            'key' => 'homepage_slider_interval_ms',
            'value' => json_encode(8500),
            'is_public' => true,
        ]);

        $section = $this->signedGetJson(self::HOMEPAGE_ENDPOINT)
            ->assertOk()
            ->json('homepage_slider');

        $this->assertIsBool($section['autoplay']);
        $this->assertTrue($section['autoplay']);
        $this->assertIsInt($section['interval_ms']);
        $this->assertSame(8500, $section['interval_ms']);
        $this->assertSame([], $section['items']);
    }

    public function test_public_items_filter_inactive_or_missing_media_and_use_stable_order(): void
    {
        $laterMedia = $this->publicImage('later.jpg');
        $firstMedia = $this->publicImage('first.jpg');
        $tiedMedia = $this->publicImage('tied.jpg');
        $inactiveMedia = $this->publicImage('inactive.jpg');
        $trashedMedia = $this->publicImage('trashed.jpg');
        $privateMedia = $this->publicImage('private.jpg');
        $privateMedia->update(['disk' => 'local']);
        $unsupportedMedia = $this->publicImage('unsupported.gif');
        $unsupportedMedia->update(['mime_type' => 'image/gif']);

        $later = HomepageSlide::factory()->create([
            'media_file_id' => $laterMedia->id,
            'title' => 'Later slide',
            'sort_order' => 20,
            'is_active' => true,
        ]);
        $first = HomepageSlide::factory()->create([
            'media_file_id' => $firstMedia->id,
            'title' => 'First slide',
            'sort_order' => 5,
            'is_active' => true,
        ]);
        $tied = HomepageSlide::factory()->create([
            'media_file_id' => $tiedMedia->id,
            'title' => 'Tied slide',
            'sort_order' => 5,
            'is_active' => true,
        ]);
        HomepageSlide::factory()->create([
            'media_file_id' => $inactiveMedia->id,
            'title' => 'Inactive slide',
            'is_active' => false,
        ]);
        HomepageSlide::factory()->create([
            'media_file_id' => null,
            'title' => 'Image-less slide',
            'is_active' => true,
        ]);
        $private = HomepageSlide::factory()->create([
            'media_file_id' => $privateMedia->id,
            'title' => 'Private media slide',
            'is_active' => true,
        ]);
        $unsupported = HomepageSlide::factory()->create([
            'media_file_id' => $unsupportedMedia->id,
            'title' => 'Unsupported image slide',
            'is_active' => true,
        ]);
        $trashed = HomepageSlide::factory()->create([
            'media_file_id' => $trashedMedia->id,
            'title' => 'Trashed media slide',
            'is_active' => true,
        ]);
        $trashedMedia->delete();

        $section = $this->signedGetJson(self::HOMEPAGE_ENDPOINT)
            ->assertOk()
            ->json('homepage_slider');
        $items = $section['items'];

        $this->assertSame([$first->id, $tied->id, $later->id], array_column($items, 'id'));
        $this->assertSame(['First slide', 'Tied slide', 'Later slide'], array_column($items, 'title'));
        $this->assertSame($firstMedia->url, $items[0]['image_url']);
        $this->assertIsInt($items[0]['id']);
        $this->assertIsString($items[0]['image_url']);
        $this->assertIsString($items[0]['image_alt']);
        $this->assertIsString($items[0]['title']);
        $this->assertIsString($items[0]['description']);
        $this->assertNull($items[0]['button_label']);
        $this->assertNull($items[0]['button_url']);
        $this->assertSame(
            ['button_label', 'button_url', 'description', 'id', 'image_alt', 'image_url', 'title'],
            $this->sortedKeys($items[0]),
        );
        $this->assertNotContains($trashed->id, array_column($items, 'id'));
        $this->assertNotContains($private->id, array_column($items, 'id'));
        $this->assertNotContains($unsupported->id, array_column($items, 'id'));
        $this->assertFalse(array_key_exists('created_at', $items[0]));
        $this->assertFalse(array_key_exists('media_file_id', $items[0]));
    }

    public function test_creating_a_slide_invalidates_warmed_homepage_cache_and_writes_audit_log(): void
    {
        $media = $this->publicImage('new-slide.jpg');
        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)
            ->assertOk()
            ->assertJsonPath('homepage_slider.items', []);

        $response = $this->actingAs($this->admin, 'sanctum')->postJson(self::ADMIN_ENDPOINT, [
            'media_file_id' => $media->id,
            'image_alt' => 'Court building',
            'title' => 'New public notice',
            'description' => 'The service desk opens at 8 AM.',
            'is_active' => true,
        ])->assertCreated();
        $slideId = $response->json('data.id');

        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)
            ->assertOk()
            ->assertJsonPath('homepage_slider.items.0.id', $slideId)
            ->assertJsonPath('homepage_slider.items.0.title', 'New public notice');

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $this->admin->id,
            'action_type' => 'create',
            'module' => 'homepage_slides',
            'record_type' => HomepageSlide::class,
            'record_id' => $slideId,
        ]);
    }

    public function test_homepage_rejects_missing_and_tampered_signatures_with_valid_signed_control(): void
    {
        $this->getJson(self::HOMEPAGE_ENDPOINT)->assertUnauthorized();

        $this->withHeaders([
            'X-API-Timestamp' => (string) now()->getTimestamp(),
            'X-API-Signature' => str_repeat('0', 64),
        ])->getJson(self::HOMEPAGE_ENDPOINT)->assertUnauthorized();

        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk();
    }

    /** @return list<string> */
    private function sortedKeys(array $payload): array
    {
        $keys = array_keys($payload);
        sort($keys);

        return $keys;
    }

    private function publicImage(string $filename): MediaFile
    {
        $path = 'homepage-slides/'.Str::uuid().'-'.$filename;
        $media = MediaFile::factory()->create([
            'disk' => 'public',
            'path' => $path,
            'mime_type' => 'image/jpeg',
            'size' => 17,
        ]);
        Storage::disk('public')->put($path, 'fake jpeg bytes');

        return $media;
    }
}
