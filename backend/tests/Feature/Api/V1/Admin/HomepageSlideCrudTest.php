<?php

namespace Tests\Feature\Api\V1\Admin;

use App\Models\HomepageSlide;
use App\Models\MediaFile;
use App\Models\User;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class HomepageSlideCrudTest extends TestCase
{
    use RefreshDatabase;

    private const ENDPOINT = '/api/v1/admin/homepage-slides';

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        Storage::fake('local');
    }

    public function test_admin_can_create_and_inspect_an_inactive_slide(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');

        $created = $this->postJson(self::ENDPOINT, $this->payload($media, [
            'image_alt' => '  Court building  ',
            'title' => '  Service update  ',
            'description' => '  Updated office hours.  ',
            'button_label' => '   ',
            'button_url' => '   ',
        ]))->assertCreated()
            ->assertJsonPath('data.media_file_id', $media->id)
            ->assertJsonPath('data.image_alt', 'Court building')
            ->assertJsonPath('data.title', 'Service update')
            ->assertJsonPath('data.description', 'Updated office hours.')
            ->assertJsonPath('data.button_label', null)
            ->assertJsonPath('data.button_url', null)
            ->assertJsonPath('data.sort_order', 0)
            ->assertJsonPath('data.is_active', false)
            ->assertJsonStructure(['data' => [
                'id', 'media_file_id', 'image_alt', 'title', 'description',
                'button_label', 'button_url', 'sort_order', 'is_active',
                'image_url', 'created_at', 'updated_at',
            ]]);

        $slideId = $created->json('data.id');
        $this->assertStringEndsWith('/storage/'.$media->path, $created->json('data.image_url'));
        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slideId,
            'media_file_id' => $media->id,
            'sort_order' => 0,
            'is_active' => false,
        ]);

        $this->getJson(self::ENDPOINT.'/'.$slideId)
            ->assertOk()
            ->assertJsonPath('data.id', $slideId)
            ->assertJsonPath('data.title', 'Service update');
    }

    public function test_index_returns_paginated_wrapped_resources(): void
    {
        $this->admin();
        HomepageSlide::factory()->count(16)->create();

        $this->getJson(self::ENDPOINT)
            ->assertOk()
            ->assertJsonCount(15, 'data')
            ->assertJsonPath('meta.total', 16)
            ->assertJsonStructure(['data' => [['id', 'image_url']], 'links', 'meta']);
    }

    public function test_missing_required_fields_return_validation_errors_without_writes(): void
    {
        $this->admin();

        $this->postJson(self::ENDPOINT, [])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['media_file_id', 'image_alt', 'title', 'description']);

        $this->assertDatabaseCount('homepage_slides', 0);
    }

    public function test_guests_and_non_it_staff_cannot_access_slide_management(): void
    {
        $this->getJson(self::ENDPOINT)->assertUnauthorized();
        $this->postJson(self::ENDPOINT, [])->assertUnauthorized();

        $this->actingAs(User::factory()->create(['role' => 'staff_humas']), 'sanctum');
        $this->getJson(self::ENDPOINT)->assertForbidden();
        $this->postJson(self::ENDPOINT, [])->assertForbidden();
    }

    public function test_admin_api_rejects_the_public_api_host(): void
    {
        $this->admin();

        $this->getJson('https://api.pn-tanahgrogot.go.id'.self::ENDPOINT)->assertNotFound();
    }

    public function test_unknown_slide_returns_not_found(): void
    {
        $this->admin();

        $this->getJson(self::ENDPOINT.'/999999')->assertNotFound();
    }

    public function test_slide_creation_accepts_only_eligible_public_raster_media(): void
    {
        $this->admin();
        $allowed = [
            $this->media('image/jpeg'),
            $this->media('image/png', $this->staticPng()),
            $this->media('image/webp', $this->staticWebp()),
        ];

        foreach ($allowed as $media) {
            $this->postJson(self::ENDPOINT, $this->payload($media))
                ->assertCreated()
                ->assertJsonPath('data.media_file_id', $media->id);
        }

        $disallowed = [
            $this->media('image/gif'),
            $this->media('image/svg+xml'),
            $this->media('video/mp4'),
            $this->media('application/pdf'),
            $this->media('image/jpeg', 'private bytes', 'local'),
            $this->media('image/jpeg', null, 'public', false),
        ];
        foreach ($disallowed as $media) {
            $this->postJson(self::ENDPOINT, $this->payload($media))
                ->assertUnprocessable()
                ->assertJsonValidationErrors('media_file_id');
        }

        $trashed = $this->media('image/jpeg');
        $trashed->delete();
        $this->postJson(self::ENDPOINT, $this->payload($trashed))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('media_file_id');

        $this->assertDatabaseCount('homepage_slides', 3);
    }

    public function test_png_and_webp_must_be_confirmed_static_before_creation(): void
    {
        $this->admin();
        $animatedAndIndeterminate = [
            $this->media('image/png', $this->animatedPng()),
            $this->media('image/png', substr($this->staticPng(), 0, 20)),
            $this->media('image/webp', $this->animatedWebp()),
            $this->media('image/webp', substr($this->staticWebp(), 0, 14)),
        ];

        foreach ($animatedAndIndeterminate as $media) {
            $this->postJson(self::ENDPOINT, $this->payload($media))
                ->assertUnprocessable()
                ->assertJsonValidationErrors('media_file_id');
            $this->assertDatabaseCount('homepage_slides', 0);
        }
    }

    public function test_unreadable_static_image_returns_a_media_validation_error(): void
    {
        $this->admin();
        $media = $this->media('image/png', $this->staticPng());
        $disk = \Mockery::mock(FilesystemAdapter::class)->makePartial();
        $disk->shouldReceive('exists')->with($media->path)->once()->andReturn(true);
        $disk->shouldReceive('get')->with($media->path)->once()->andReturn(null);
        Storage::shouldReceive('disk')->with('public')->andReturn($disk);

        $this->postJson(self::ENDPOINT, $this->payload($media))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('media_file_id');

        $this->assertDatabaseCount('homepage_slides', 0);
    }

    public function test_cta_fields_must_be_paired_and_destinations_must_be_safe(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');

        foreach ([
            ['button_label' => 'Open'],
            ['button_url' => '/contact'],
        ] as $cta) {
            $this->postJson(self::ENDPOINT, $this->payload($media, $cta))
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['button_label', 'button_url']);
        }

        foreach ([
            '//attacker.example/path',
            'javascript:alert(1)',
            'data:text/html,unsafe',
            'ftp://example.com/file',
            'https://example.com\\@attacker.example',
            "https://example.com/path\r\nLocation: https://attacker.example",
            'https://',
        ] as $url) {
            $this->postJson(self::ENDPOINT, $this->payload($media, [
                'button_label' => 'Open',
                'button_url' => $url,
            ]))->assertUnprocessable()->assertJsonValidationErrors('button_url');
        }

        $this->assertDatabaseCount('homepage_slides', 0);
    }

    public function test_safe_root_relative_and_absolute_http_urls_are_accepted(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');

        foreach (['/halaman/layanan', 'https://court.example/notice'] as $url) {
            $this->postJson(self::ENDPOINT, $this->payload($media, [
                'button_label' => 'Read more',
                'button_url' => $url,
            ]))->assertCreated()->assertJsonPath('data.button_url', $url);
        }
    }

    public function test_uploaded_slide_files_are_not_accepted_in_place_of_media_ids(): void
    {
        $this->admin();

        $this->withHeader('Accept', 'application/json')->post(self::ENDPOINT, [
            'media_file_id' => UploadedFile::fake()->image('slide.jpg'),
            'image_alt' => 'Court building',
            'title' => 'Service update',
            'description' => 'Updated office hours.',
        ])->assertUnprocessable()->assertJsonValidationErrors('media_file_id');

        $this->assertDatabaseCount('homepage_slides', 0);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_put_and_patch_updates_preserve_omitted_persisted_fields_and_trim_submitted_text(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');
        $created = $this->postJson(self::ENDPOINT, $this->payload($media, [
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
            'sort_order' => 3,
        ]));
        $slideId = $created->json('data.id');

        $this->putJson(self::ENDPOINT.'/'.$slideId, [
            'image_alt' => '  Courthouse facade  ',
            'title' => '  Retitled slide  ',
        ])->assertOk()
            ->assertJsonPath('data.id', $slideId)
            ->assertJsonPath('data.image_alt', 'Courthouse facade')
            ->assertJsonPath('data.title', 'Retitled slide')
            ->assertJsonPath('data.description', 'Updated office hours.')
            ->assertJsonPath('data.media_file_id', $media->id)
            ->assertJsonPath('data.button_label', 'Read more')
            ->assertJsonPath('data.button_url', '/halaman/layanan')
            ->assertJsonPath('data.sort_order', 3)
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slideId,
            'media_file_id' => $media->id,
            'image_alt' => 'Courthouse facade',
            'title' => 'Retitled slide',
            'description' => 'Updated office hours.',
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
            'sort_order' => 3,
            'is_active' => false,
        ]);

        $this->patchJson(self::ENDPOINT.'/'.$slideId, [
            'description' => '  Patched description.  ',
        ])->assertOk()
            ->assertJsonPath('data.description', 'Patched description.')
            ->assertJsonPath('data.title', 'Retitled slide')
            ->assertJsonPath('data.image_alt', 'Courthouse facade');
    }

    public function test_paired_null_cta_fields_clear_an_existing_destination(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');
        $created = $this->postJson(self::ENDPOINT, $this->payload($media, [
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
        ]));
        $slideId = $created->json('data.id');

        $this->putJson(self::ENDPOINT.'/'.$slideId, [
            'button_label' => null,
            'button_url' => null,
        ])->assertOk()
            ->assertJsonPath('data.button_label', null)
            ->assertJsonPath('data.button_url', null);

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slideId,
            'button_label' => null,
            'button_url' => null,
        ]);
    }

    public function test_half_cleared_cta_pairs_are_rejected_without_partial_writes(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');
        $withCta = HomepageSlide::factory()->create([
            'media_file_id' => $media->id,
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
        ]);

        foreach (['button_label', 'button_url'] as $field) {
            $this->patchJson(self::ENDPOINT.'/'.$withCta->id, [$field => null])
                ->assertUnprocessable()
                ->assertJsonValidationErrors(['button_label', 'button_url']);
            $this->assertDatabaseHas('homepage_slides', [
                'id' => $withCta->id,
                'button_label' => 'Read more',
                'button_url' => '/halaman/layanan',
            ]);
        }

        $this->putJson(self::ENDPOINT.'/'.$withCta->id, [
            'button_label' => 'Renamed',
            'button_url' => null,
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['button_label', 'button_url']);

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $withCta->id,
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
        ]);

        $withoutCta = HomepageSlide::factory()->create(['media_file_id' => $media->id]);

        $this->putJson(self::ENDPOINT.'/'.$withoutCta->id, [
            'button_url' => '/halaman/layanan',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['button_label', 'button_url']);

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $withoutCta->id,
            'button_label' => null,
            'button_url' => null,
        ]);
    }

    public function test_unsafe_cta_destination_merged_with_existing_label_is_rejected_without_writes(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');
        $slide = HomepageSlide::factory()->create([
            'media_file_id' => $media->id,
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
        ]);

        $this->putJson(self::ENDPOINT.'/'.$slide->id, [
            'button_url' => 'javascript:alert(1)',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors('button_url');

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slide->id,
            'button_label' => 'Read more',
            'button_url' => '/halaman/layanan',
        ]);
    }

    public function test_updates_can_reorder_activate_and_deactivate_with_a_stable_list_order(): void
    {
        $this->admin();
        $first = HomepageSlide::factory()->create(['sort_order' => 10, 'is_active' => true]);
        $second = HomepageSlide::factory()->create([
            'sort_order' => 0,
            'media_file_id' => $this->media('image/jpeg')->id,
        ]);
        $third = HomepageSlide::factory()->create(['sort_order' => 5, 'is_active' => true]);

        $this->putJson(self::ENDPOINT.'/'.$first->id, ['sort_order' => 1])
            ->assertOk()
            ->assertJsonPath('data.sort_order', 1);
        $this->putJson(self::ENDPOINT.'/'.$second->id, ['is_active' => true])
            ->assertOk()
            ->assertJsonPath('data.is_active', true);
        $this->putJson(self::ENDPOINT.'/'.$third->id, ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->getJson(self::ENDPOINT)
            ->assertOk()
            ->assertJsonPath('data.0.id', $second->id)
            ->assertJsonPath('data.0.is_active', true)
            ->assertJsonPath('data.1.id', $first->id)
            ->assertJsonPath('data.1.sort_order', 1)
            ->assertJsonPath('data.2.id', $third->id)
            ->assertJsonPath('data.2.is_active', false);

        $this->assertDatabaseHas('homepage_slides', ['id' => $first->id, 'sort_order' => 1]);
        $this->assertDatabaseHas('homepage_slides', ['id' => $second->id, 'is_active' => true]);
        $this->assertDatabaseHas('homepage_slides', ['id' => $third->id, 'is_active' => false]);
    }

    public function test_updating_or_destroying_unknown_slides_returns_not_found(): void
    {
        $this->admin();

        $this->putJson(self::ENDPOINT.'/999999', ['title' => 'Ghost'])->assertNotFound();
        $this->patchJson(self::ENDPOINT.'/999999', ['title' => 'Ghost'])->assertNotFound();
        $this->deleteJson(self::ENDPOINT.'/999999')->assertNotFound();

        $this->assertDatabaseCount('homepage_slides', 0);
    }

    public function test_guests_cannot_mutate_slides(): void
    {
        $slide = HomepageSlide::factory()->create(['title' => 'Service update']);

        $this->putJson(self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertUnauthorized();
        $this->patchJson(self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertUnauthorized();
        $this->deleteJson(self::ENDPOINT.'/'.$slide->id)
            ->assertUnauthorized();

        $this->assertDatabaseHas('homepage_slides', ['id' => $slide->id, 'title' => 'Service update']);
    }

    public function test_non_it_staff_cannot_mutate_slides(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'staff_humas']), 'sanctum');
        $slide = HomepageSlide::factory()->create(['title' => 'Service update']);

        $this->putJson(self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertForbidden();
        $this->patchJson(self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertForbidden();
        $this->deleteJson(self::ENDPOINT.'/'.$slide->id)
            ->assertForbidden();

        $this->assertDatabaseHas('homepage_slides', ['id' => $slide->id, 'title' => 'Service update']);
    }

    public function test_public_api_host_rejects_slide_mutations(): void
    {
        $this->admin();
        $slide = HomepageSlide::factory()->create(['title' => 'Service update']);

        $this->putJson('https://api.pn-tanahgrogot.go.id'.self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertNotFound();
        $this->patchJson('https://api.pn-tanahgrogot.go.id'.self::ENDPOINT.'/'.$slide->id, ['title' => 'Tampered'])
            ->assertNotFound();
        $this->deleteJson('https://api.pn-tanahgrogot.go.id'.self::ENDPOINT.'/'.$slide->id)
            ->assertNotFound();

        $this->assertDatabaseHas('homepage_slides', ['id' => $slide->id, 'title' => 'Service update']);
    }

    public function test_destroying_a_slide_preserves_shared_media_for_remaining_slides(): void
    {
        $this->admin();
        $media = $this->media('image/jpeg');
        $doomed = HomepageSlide::factory()->create(['media_file_id' => $media->id, 'title' => 'Doomed slide']);
        $kept = HomepageSlide::factory()->create(['media_file_id' => $media->id, 'title' => 'Kept slide']);

        $this->deleteJson(self::ENDPOINT.'/'.$doomed->id)
            ->assertNoContent();

        $this->assertDatabaseCount('homepage_slides', 1);
        $this->assertDatabaseHas('media_files', ['id' => $media->id, 'path' => $media->path]);
        $this->assertTrue(Storage::disk('public')->exists($media->path));
        $this->assertSame('test bytes', Storage::disk('public')->get($media->path));

        $keptResponse = $this->getJson(self::ENDPOINT.'/'.$kept->id)
            ->assertOk()
            ->assertJsonPath('data.id', $kept->id)
            ->assertJsonPath('data.media_file_id', $media->id)
            ->assertJsonPath('data.title', 'Kept slide');
        $this->assertStringEndsWith('/storage/'.$media->path, (string) $keptResponse->json('data.image_url'));

        $this->getJson(self::ENDPOINT.'/'.$doomed->id)
            ->assertNotFound();
    }

    public function test_updates_accept_only_eligible_public_raster_media_replacements(): void
    {
        $this->admin();
        $current = $this->media('image/jpeg');
        $slide = HomepageSlide::factory()->create(['media_file_id' => $current->id]);

        $eligible = [
            $this->media('image/jpeg'),
            $this->media('image/png', $this->staticPng()),
            $this->media('image/webp', $this->staticWebp()),
        ];
        foreach ($eligible as $media) {
            $this->putJson(self::ENDPOINT.'/'.$slide->id, ['media_file_id' => $media->id])
                ->assertOk()
                ->assertJsonPath('data.media_file_id', $media->id);
            $current = $media;
        }

        $ineligible = [
            $this->media('image/gif'),
            $this->media('image/svg+xml'),
            $this->media('video/mp4'),
            $this->media('application/pdf'),
            $this->media('image/jpeg', 'private bytes', 'local'),
            $this->media('image/jpeg', null, 'public', false),
        ];
        foreach ($ineligible as $media) {
            $this->putJson(self::ENDPOINT.'/'.$slide->id, ['media_file_id' => $media->id])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('media_file_id');
            $this->assertDatabaseHas('homepage_slides', [
                'id' => $slide->id,
                'media_file_id' => $current->id,
            ]);
        }

        $trashed = $this->media('image/jpeg');
        $trashed->delete();
        $this->putJson(self::ENDPOINT.'/'.$slide->id, ['media_file_id' => $trashed->id])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('media_file_id');
        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slide->id,
            'media_file_id' => $current->id,
        ]);
    }

    public function test_updates_reject_animated_or_indeterminate_png_and_webp_without_writes(): void
    {
        $this->admin();
        $jpeg = $this->media('image/jpeg');
        $slide = HomepageSlide::factory()->create(['media_file_id' => $jpeg->id]);

        $animatedAndIndeterminate = [
            $this->media('image/png', $this->animatedPng()),
            $this->media('image/png', substr($this->staticPng(), 0, 20)),
            $this->media('image/webp', $this->animatedWebp()),
            $this->media('image/webp', substr($this->staticWebp(), 0, 14)),
        ];

        foreach ($animatedAndIndeterminate as $media) {
            $this->putJson(self::ENDPOINT.'/'.$slide->id, ['media_file_id' => $media->id])
                ->assertUnprocessable()
                ->assertJsonValidationErrors('media_file_id');
            $this->assertDatabaseHas('homepage_slides', [
                'id' => $slide->id,
                'media_file_id' => $jpeg->id,
            ]);
        }
    }

    public function test_activation_with_ineligible_media_is_blocked_while_repair_and_deactivation_stay_available(): void
    {
        $this->admin();

        $animated = $this->media('image/png', $this->animatedPng());
        $blocked = HomepageSlide::factory()->create(['media_file_id' => $animated->id]);
        $this->putJson(self::ENDPOINT.'/'.$blocked->id, ['is_active' => true])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('media_file_id');
        $this->assertDatabaseHas('homepage_slides', ['id' => $blocked->id, 'is_active' => false]);

        $imageless = HomepageSlide::factory()->create(['media_file_id' => null]);
        $this->putJson(self::ENDPOINT.'/'.$imageless->id, ['is_active' => true])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('media_file_id');
        $this->assertDatabaseHas('homepage_slides', ['id' => $imageless->id, 'is_active' => false]);

        $trashed = $this->media('image/jpeg');
        $repaired = HomepageSlide::factory()->create([
            'media_file_id' => $trashed->id,
            'title' => 'Stale heading',
            'is_active' => true,
        ]);
        $trashed->delete();

        $this->putJson(self::ENDPOINT.'/'.$repaired->id, ['title' => '  Repaired heading  '])
            ->assertOk()
            ->assertJsonPath('data.title', 'Repaired heading');
        $this->putJson(self::ENDPOINT.'/'.$repaired->id, ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.is_active', false);
        $this->assertDatabaseHas('homepage_slides', [
            'id' => $repaired->id,
            'title' => 'Repaired heading',
            'is_active' => false,
        ]);
    }

    public function test_updates_reject_null_required_fields_and_out_of_bounds_values_without_writes(): void
    {
        $this->admin();
        $slide = HomepageSlide::factory()->create([
            'image_alt' => 'Court building',
            'title' => 'Service update',
            'description' => 'Updated office hours.',
        ]);
        $endpoint = self::ENDPOINT.'/'.$slide->id;

        $this->putJson($endpoint, ['title' => null])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('title');
        $this->putJson($endpoint, ['image_alt' => '   '])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('image_alt');
        $this->putJson($endpoint, ['image_alt' => str_repeat('a', 256)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('image_alt');
        $this->putJson($endpoint, ['title' => str_repeat('a', 181)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('title');
        $this->putJson($endpoint, ['description' => str_repeat('a', 1001)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('description');
        $this->putJson($endpoint, ['button_label' => str_repeat('a', 81)])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('button_label');
        $this->putJson($endpoint, ['sort_order' => -1])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('sort_order');
        $this->putJson($endpoint, ['sort_order' => 2147483648])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('sort_order');

        $this->assertDatabaseHas('homepage_slides', [
            'id' => $slide->id,
            'image_alt' => 'Court building',
            'title' => 'Service update',
            'description' => 'Updated office hours.',
            'sort_order' => 0,
        ]);

        $this->putJson($endpoint, ['sort_order' => 2147483647])
            ->assertOk()
            ->assertJsonPath('data.sort_order', 2147483647);
    }

    private function admin(): void
    {
        $this->actingAs(User::factory()->create(['role' => 'admin_it']), 'sanctum');
    }

    private function payload(MediaFile $media, array $overrides = []): array
    {
        return array_replace([
            'media_file_id' => $media->id,
            'image_alt' => 'Court building',
            'title' => 'Service update',
            'description' => 'Updated office hours.',
        ], $overrides);
    }

    private function media(string $mime, ?string $bytes = null, string $disk = 'public', bool $store = true): MediaFile
    {
        $extension = match ($mime) {
            'image/png' => 'png',
            'image/webp' => 'webp',
            'image/jpeg' => 'jpg',
            default => 'bin',
        };
        $path = 'slider/'.Str::uuid().'.'.$extension;
        $media = MediaFile::factory()->create([
            'disk' => $disk,
            'path' => $path,
            'mime_type' => $mime,
            'size' => strlen($bytes ?? 'test bytes'),
        ]);

        if ($store) {
            Storage::disk($disk)->put($path, $bytes ?? 'test bytes');
        }

        return $media;
    }

    private function staticPng(): string
    {
        $image = imagecreatetruecolor(1, 1);
        ob_start();
        imagepng($image);
        imagedestroy($image);

        return (string) ob_get_clean();
    }

    private function animatedPng(): string
    {
        $png = $this->staticPng();
        $ihdrLength = unpack('N', substr($png, 8, 4))[1];
        $insertAt = 8 + 12 + $ihdrLength;
        $payload = pack('N', 2).pack('N', 0);
        $crc = hex2bin(hash('crc32b', 'acTL'.$payload));
        $chunk = pack('N', strlen($payload)).'acTL'.$payload.$crc;

        return substr($png, 0, $insertAt).$chunk.substr($png, $insertAt);
    }

    private function staticWebp(): string
    {
        return $this->webp(['VP8 ' => str_repeat("\x00", 10)]);
    }

    private function animatedWebp(): string
    {
        return $this->webp([
            'VP8X' => "\x02".str_repeat("\x00", 9),
            'ANMF' => "\x00\x00\x00\x00",
        ]);
    }

    /** @param array<string, string> $chunks */
    private function webp(array $chunks): string
    {
        $body = 'WEBP';
        foreach ($chunks as $fourcc => $payload) {
            $body .= $fourcc.pack('V', strlen($payload)).$payload;
            if (strlen($payload) % 2 === 1) {
                $body .= "\x00";
            }
        }

        return 'RIFF'.pack('V', strlen($body)).$body;
    }
}
