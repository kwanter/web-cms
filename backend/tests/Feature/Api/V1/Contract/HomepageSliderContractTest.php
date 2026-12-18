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
        // Rolling deployments still need the fallback before the additive
        // settings migration has run.
        Setting::query()->whereIn('key', ['homepage_slider_autoplay', 'homepage_slider_interval_ms'])->delete();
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
        Setting::query()->updateOrCreate(['key' => 'homepage_slider_autoplay'], [
            'group' => 'homepage_slider',
            'key' => 'homepage_slider_autoplay',
            'value' => json_encode(true),
            'is_public' => true,
        ]);
        Setting::query()->updateOrCreate(['key' => 'homepage_slider_interval_ms'], [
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

    public function test_updates_invalidate_warmed_homepage_order_and_content_and_write_audit(): void
    {
        $first = HomepageSlide::factory()->create([
            'media_file_id' => $this->publicImage('first-cache.jpg')->id,
            'title' => 'Original first notice', 'sort_order' => 1, 'is_active' => true,
            'button_label' => 'Read notice', 'button_url' => '/notice',
        ]);
        $second = HomepageSlide::factory()->create([
            'media_file_id' => $this->publicImage('second-cache.jpg')->id,
            'sort_order' => 2, 'is_active' => true,
        ]);
        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk()
            ->assertJsonPath('homepage_slider.items.0.id', $first->id);

        $this->actingAs($this->admin, 'sanctum')->patchJson(self::ADMIN_ENDPOINT.'/'.$first->id, [
            'title' => 'Updated first notice', 'sort_order' => 3,
            'button_label' => null, 'button_url' => null,
        ])->assertOk();
        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk()
            ->assertJsonPath('homepage_slider.items.0.id', $second->id)
            ->assertJsonPath('homepage_slider.items.1.title', 'Updated first notice')
            ->assertJsonPath('homepage_slider.items.1.button_label', null)
            ->assertJsonPath('homepage_slider.items.1.button_url', null);

        $this->patchJson(self::ADMIN_ENDPOINT.'/'.$first->id, ['is_active' => false])->assertOk();
        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk()
            ->assertJsonCount(1, 'homepage_slider.items')
            ->assertJsonPath('homepage_slider.items.0.id', $second->id);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $this->admin->id, 'action_type' => 'update',
            'module' => 'homepage_slides', 'record_type' => HomepageSlide::class,
            'record_id' => $first->id,
        ]);
    }

    public function test_deletion_invalidates_warmed_homepage_and_preserves_shared_media_with_audit(): void
    {
        $media = $this->publicImage('shared-cache.jpg');
        $slide = HomepageSlide::factory()->create(['media_file_id' => $media->id, 'is_active' => true]);
        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk()
            ->assertJsonPath('homepage_slider.items.0.id', $slide->id);

        $this->actingAs($this->admin, 'sanctum')->deleteJson(self::ADMIN_ENDPOINT.'/'.$slide->id)->assertNoContent();

        $this->signedGetJson(self::HOMEPAGE_ENDPOINT)->assertOk()->assertJsonPath('homepage_slider.items', []);
        $this->assertDatabaseHas('media_files', ['id' => $media->id, 'deleted_at' => null]);
        Storage::disk('public')->assertExists($media->path);
        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $this->admin->id, 'action_type' => 'delete',
            'module' => 'homepage_slides', 'record_type' => HomepageSlide::class,
            'record_id' => $slide->id,
        ]);
    }

    public function test_export_documents_the_signed_public_slider_shape(): void
    {
        $document = $this->openApiDocument();
        $homepage = $this->responseSchema($document, '/public/homepage', 'get', '200');
        $this->assertContains('homepage_slider', $homepage['required']);
        $slider = $this->resolveSchema($document, $homepage['properties']['homepage_slider']);
        $this->assertSame('object', $slider['type']);
        $this->assertEqualsCanonicalizing(['autoplay', 'interval_ms', 'items'], $slider['required']);
        $this->assertSame('boolean', $slider['properties']['autoplay']['type']);
        $this->assertSame('integer', $slider['properties']['interval_ms']['type']);
        $this->assertSame('array', $slider['properties']['items']['type']);
        $item = $this->resolveSchema($document, $slider['properties']['items']['items']);
        $fields = [
            'id' => 'integer', 'image_url' => 'string', 'image_alt' => 'string',
            'title' => 'string', 'description' => 'string',
            'button_label' => ['string', 'null'], 'button_url' => ['string', 'null'],
        ];
        $this->assertEqualsCanonicalizing(array_keys($fields), array_keys($item['properties']));
        $this->assertEqualsCanonicalizing(array_keys($fields), $item['required']);
        foreach ($fields as $field => $type) {
            $this->assertSame($type, $this->resolveSchema($document, $item['properties'][$field])['type'], $field);
        }
    }

    public function test_export_documents_admin_list_create_and_show_envelopes(): void
    {
        $document = $this->openApiDocument();
        $list = $this->responseSchema($document, '/admin/homepage-slides', 'get', '200');
        $this->assertEqualsCanonicalizing(['data', 'links', 'meta'], array_keys($list['properties']));
        $this->assertSame('array', $list['properties']['data']['type']);
        $meta = $this->resolveSchema($document, $list['properties']['meta']);
        foreach (['current_page', 'last_page', 'per_page', 'total'] as $field) {
            $this->assertSame('integer', $meta['properties'][$field]['type'], $field);
        }
        $links = $this->resolveSchema($document, $list['properties']['links']);
        $this->assertEqualsCanonicalizing(['first', 'last', 'prev', 'next'], array_keys($links['properties']));
        $resource = $this->resolveSchema($document, $list['properties']['data']['items']);
        foreach ([
            ['/admin/homepage-slides', 'post', '201'],
            ['/admin/homepage-slides/{homepageSlide}', 'get', '200'],
        ] as [$path, $method, $status]) {
            $envelope = $this->responseSchema($document, $path, $method, $status);
            $this->assertSame($resource, $this->resolveSchema($document, $envelope['properties']['data']));
        }
        $fields = [
            'id' => 'integer', 'media_file_id' => ['integer', 'null'],
            'image_alt' => 'string', 'title' => 'string', 'description' => 'string',
            'button_label' => ['string', 'null'], 'button_url' => ['string', 'null'],
            'sort_order' => 'integer', 'is_active' => 'boolean',
            'image_url' => ['string', 'null'],
            'created_at' => ['string', 'null'], 'updated_at' => ['string', 'null'],
        ];
        $this->assertEqualsCanonicalizing(array_keys($fields), array_keys($resource['properties']));
        $this->assertEqualsCanonicalizing(array_keys($fields), $resource['required']);
        foreach ($fields as $field => $type) {
            $this->assertSame($type, $resource['properties'][$field]['type'], $field);
        }
        foreach (['put', 'patch', 'delete'] as $method) {
            $this->assertArrayHasKey($method, $document['paths']['/admin/homepage-slides/{homepageSlide}']);
        }
    }

    public function test_export_documents_partial_updates_and_media_preserving_deletion(): void
    {
        $document = $this->openApiDocument();
        $path = '/admin/homepage-slides/{homepageSlide}';
        foreach (['put', 'patch', 'delete'] as $method) {
            $this->assertArrayHasKey($method, $document['paths'][$path]);
            $operation = $document['paths'][$path][$method];
            $this->assertSame([['homepageSlideSession' => []]], $operation['security']);
            $servers = $operation['servers'] ?? $document['paths'][$path]['servers'] ?? $document['servers'];
            $this->assertSame([['url' => 'https://admin-api.pn-tanahgrogot.go.id/api/v1']], $servers);
            $parameters = array_column($operation['parameters'], null, 'name');
            $this->assertTrue($parameters['Origin']['required']);
            $this->assertTrue($parameters['X-CSRF-TOKEN']['required']);
            foreach (['401', '403', '404', '419'] as $status) {
                $this->assertArrayHasKey($status, $operation['responses']);
            }
            if ($method === 'delete') {
                $this->assertArrayHasKey('204', $operation['responses']);
                $this->assertArrayNotHasKey('content', $operation['responses']['204']);
                $this->assertStringContainsString('shared media', $operation['description']);

                continue;
            }
            $request = $this->resolveSchema($document, $operation['requestBody']['content']['application/json']['schema']);
            $this->assertSame([], $request['required'] ?? []);
            foreach (['image_alt' => 255, 'title' => 180, 'description' => 1000, 'button_label' => 80, 'button_url' => 2048] as $field => $limit) {
                $this->assertSame($limit, $request['properties'][$field]['maxLength']);
            }
            $this->assertSame(['string', 'null'], $request['properties']['button_label']['type']);
            $this->assertSame(['string', 'null'], $request['properties']['button_url']['type']);
            $this->assertSame('integer', $request['properties']['media_file_id']['type']);
            $this->assertStringContainsString('omitted', $operation['description']);
            $this->assertStringContainsString('static PNG', $operation['description']);
            $this->assertStringContainsString('422', $operation['description']);
            $updated = $this->responseSchema($document, $path, $method, '200');
            $shown = $this->responseSchema($document, $path, 'get', '200');
            $this->assertSame($shown, $updated);
            $this->responseSchema($document, $path, $method, '422');
        }
    }

    public function test_export_documents_create_limits_and_validation_errors(): void
    {
        $document = $this->openApiDocument();
        $operation = $document['paths']['/admin/homepage-slides']['post'] ?? [];
        $this->assertArrayHasKey('requestBody', $operation);
        $schema = $this->resolveSchema($document, $operation['requestBody']['content']['application/json']['schema']);
        $this->assertEqualsCanonicalizing(['media_file_id', 'image_alt', 'title', 'description'], $schema['required']);
        foreach (['image_alt' => 255, 'title' => 180, 'description' => 1000, 'button_label' => 80, 'button_url' => 2048] as $field => $limit) {
            $this->assertSame($limit, $schema['properties'][$field]['maxLength'], $field);
        }
        $this->assertSame('integer', $schema['properties']['media_file_id']['type']);
        $this->assertSame(1, $schema['properties']['media_file_id']['minimum']);
        $this->assertSame('integer', $schema['properties']['sort_order']['type']);
        $this->assertSame(0, $schema['properties']['sort_order']['minimum']);
        $this->assertSame(2147483647, $schema['properties']['sort_order']['maximum']);
        $this->assertSame('boolean', $schema['properties']['is_active']['type']);
        foreach (['button_label', 'button_url'] as $field) {
            $this->assertSame(['string', 'null'], $schema['properties'][$field]['type']);
        }
        $errors = $this->responseSchema($document, '/admin/homepage-slides', 'post', '422');
        $this->assertSame('string', $errors['properties']['message']['type']);
        $this->assertSame('object', $errors['properties']['errors']['type']);
        $this->assertSame('array', $errors['properties']['errors']['additionalProperties']['type']);
        $this->assertSame('string', $errors['properties']['errors']['additionalProperties']['items']['type']);
    }

    public function test_export_documents_signing_and_admin_access_failures(): void
    {
        $document = $this->openApiDocument();
        $public = $document['paths']['/public/homepage']['get'];
        $this->assertSame([], $public['security']);
        $parameters = array_column($public['parameters'] ?? [], null, 'name');
        foreach (['X-API-Timestamp', 'X-API-Signature'] as $name) {
            $this->assertArrayHasKey($name, $parameters);
            $this->assertSame('header', $parameters[$name]['in']);
            $this->assertTrue($parameters[$name]['required']);
        }
        $this->assertArrayHasKey('401', $public['responses']);
        foreach ([['/admin/homepage-slides', 'get'], ['/admin/homepage-slides', 'post'], ['/admin/homepage-slides/{homepageSlide}', 'get']] as [$path, $method]) {
            $operation = $document['paths'][$path][$method];
            foreach (['401', '403'] as $status) {
                $this->assertArrayHasKey($status, $operation['responses'], "{$method} {$path}");
            }
            $this->assertNotEmpty($operation['description'] ?? '', 'Document Admin IT session, CMS Origin, and CSRF requirements.');
        }
        $this->assertArrayHasKey('404', $document['paths']['/admin/homepage-slides/{homepageSlide}']['get']['responses']);
    }

    public function test_export_uses_the_cms_host_and_session_security_for_slider_admin_operations(): void
    {
        $document = $this->openApiDocument();
        $session = ['homepageSlideSession' => []];
        foreach ([['/admin/homepage-slides', 'get'], ['/admin/homepage-slides', 'post'], ['/admin/homepage-slides/{homepageSlide}', 'get']] as [$path, $method]) {
            $operation = $document['paths'][$path][$method];
            $servers = $operation['servers'] ?? $document['paths'][$path]['servers'] ?? $document['servers'];
            $this->assertSame([['url' => 'https://admin-api.pn-tanahgrogot.go.id/api/v1']], $servers);
            $expectedSecurity = $method === 'get' ? [$session, ['http' => []]] : [$session];
            $this->assertSame($expectedSecurity, $operation['security'] ?? null, "{$method} {$path}");
            $parameters = array_column($operation['parameters'], null, 'name');
            $this->assertTrue($parameters['Origin']['required']);
            if ($method === 'post') {
                $this->assertTrue($parameters['X-CSRF-TOKEN']['required']);
                $this->assertArrayHasKey('419', $operation['responses']);
            }
        }
        $scheme = $document['components']['securitySchemes']['homepageSlideSession'];
        $this->assertSame('apiKey', $scheme['type']);
        $this->assertSame('cookie', $scheme['in']);
        $this->assertSame('web-cms-admin-session', $scheme['name']);
    }

    public function test_slider_documentation_overrides_leave_unrelated_transport_policy_unchanged(): void
    {
        $document = $this->openApiDocument();
        $this->assertSame([['http' => []]], $document['security']);
        $this->assertSame([['url' => 'https://api.pn-tanahgrogot.go.id/api/v1']], $document['servers']);
        $other = $document['paths']['/admin/applications']['get'];
        $this->assertArrayNotHasKey('servers', $document['paths']['/admin/applications']);
        $this->assertArrayNotHasKey('servers', $other);
        $this->assertArrayNotHasKey('security', $other);
        $this->assertSame([], $document['paths']['/public/homepage']['get']['security']);
    }

    public function test_export_documents_strict_playback_settings_in_the_existing_batch_transport(): void
    {
        $document = $this->openApiDocument();
        $operation = $document['paths']['/admin/settings']['put'];
        $description = $operation['description'] ?? '';
        foreach (['homepage_slider_autoplay', 'homepage_slider_interval_ms', 'false', '6000', '5000', '30000', 'JSON', 'strings', '422', 'entire batch'] as $term) {
            $this->assertStringContainsString($term, $description);
        }
        $request = $this->resolveSchema($document, $operation['requestBody']['content']['application/json']['schema']);
        $items = $request['properties']['settings']['items'];
        $this->assertSame('string', $items['properties']['key']['type']);
        // Values are key-dependent: generic settings still accept structured
        // values, and playback adds JSON booleans/integers, not strings only.
        $this->assertArrayHasKey('value', $items['properties']);
        $this->assertArrayNotHasKey('type', $items['properties']['value']);
        $this->responseSchema($document, '/admin/settings', 'put', '422');
        $this->responseSchema($document, '/admin/settings', 'put', '200');
    }

    private function openApiDocument(): array
    {
        $document = json_decode(file_get_contents(storage_path('api-specs/openapi.json')), true, 512, JSON_THROW_ON_ERROR);
        $this->assertIsArray($document);

        return $document;
    }

    private function responseSchema(array $document, string $path, string $method, string $status): array
    {
        $responses = $document['paths'][$path][$method]['responses'] ?? [];
        $this->assertArrayHasKey($status, $responses, "{$method} {$path}");
        $response = $this->resolveSchema($document, $responses[$status]);

        return $this->resolveSchema($document, $response['content']['application/json']['schema']);
    }

    private function resolveSchema(array $document, array $schema): array
    {
        while (isset($schema['$ref'])) {
            $this->assertStringStartsWith('#/', $schema['$ref']);
            $resolved = $document;
            foreach (explode('/', substr($schema['$ref'], 2)) as $part) {
                $part = str_replace(['~1', '~0'], ['/', '~'], $part);
                $this->assertArrayHasKey($part, $resolved);
                $resolved = $resolved[$part];
            }
            unset($schema['$ref']);
            $schema = array_replace($resolved, $schema);
        }

        return $schema;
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
