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
