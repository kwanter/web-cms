<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Contract;

use Dedoc\Scramble\Generator;
use Dedoc\Scramble\Scramble;
use PHPUnit\Framework\Attributes\Test;
use Tests\TestCase;

/**
 * Pins the OpenAPI schemas round-11 repaired. These five endpoints were {}
 * (un-inferable through CachesPublicResponses::cachePublicly()->mixed),
 * /public/search described results as string[] maxItems 0, and every id
 * inferred as string while the wire sends a number. If this test fails
 * after an edit, the spec regressed — fix the inference, not the test.
 *
 * Spec is generated in-process exactly as `scramble:export` does it:
 * Generator::__invoke(Scramble::getGeneratorConfig('default')). Paths are
 * relative to the server URL (api/v1 prefix stripped by api_path config),
 * so spec keys are "/public/...", not "/api/v1/public/...".
 */
class OpenApiSpecShapeTest extends TestCase
{
    private array $spec;

    protected function setUp(): void
    {
        parent::setUp();
        // Generator::toArray() emits stdClass for empty objects ({} schemas); normalize to arrays so a collapsed schema reads as [].
        $this->spec = json_decode(json_encode(app(Generator::class)(Scramble::getGeneratorConfig('default'))), true);
    }

    private function schemaFor(string $path): array
    {
        $responses = $this->spec['paths'][$path]['get']['responses'] ?? null;
        $this->assertNotNull($responses, "Path {$path} missing from spec.");

        return $responses['200']['content']['application/json']['schema'] ?? [];
    }

    #[Test]
    public function posts_index_schema_has_data_envelope_with_typed_items(): void
    {
        $schema = $this->schemaFor('/public/posts');
        $this->assertNotSame([], $schema, 'posts schema collapsed to {}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
        $this->assertSame('integer', $props['data']['items']['properties']['id']['type'] ?? null);
        // Envelope is the flat LengthAwarePaginator::toArray() wire shape (current_page,
        // from, to, last_page, links, ... at the top level) — NOT data/links/meta nesting.
        $this->assertArrayHasKey('current_page', $props);
        $this->assertArrayHasKey('total', $props);
    }

    #[Test]
    public function post_show_schema_has_post_and_related(): void
    {
        $schema = $this->schemaFor('/public/posts/{post}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('post', $props);
        $this->assertArrayHasKey('related', $props);
        $this->assertSame('integer', $props['post']['properties']['id']['type'] ?? null);
    }

    #[Test]
    public function page_show_schema_has_page(): void
    {
        $schema = $this->schemaFor('/public/pages/{post}');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('page', $props);
        $this->assertSame('integer', $props['page']['properties']['id']['type'] ?? null);
    }

    #[Test]
    public function gallery_schema_has_data_envelope(): void
    {
        $schema = $this->schemaFor('/public/gallery');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
        // The public gallery item is the TICKET-01 trimmed shape (no internal
        // id/disk/timestamps). `title` is the typed-item inference canary.
        $this->assertSame('string', $props['data']['items']['properties']['title']['type'] ?? null);
        $this->assertArrayHasKey('file_url', $props['data']['items']['properties'] ?? []);
    }

    #[Test]
    public function jadwal_sidang_schema_has_data_envelope(): void
    {
        $schema = $this->schemaFor('/public/jadwal-sidang');
        $props = $schema['properties'] ?? [];
        $this->assertArrayHasKey('data', $props);
        $fields = $props['data']['items']['properties'] ?? [];
        $this->assertArrayHasKey('case_number', $fields);
        $this->assertArrayNotHasKey('raw_payload', $fields);
    }

    #[Test]
    public function search_schema_results_are_objects_not_strings(): void
    {
        $schema = $this->schemaFor('/public/search');
        $branches = $schema['anyOf'] ?? [$schema];
        $withResults = null;
        foreach ($branches as $branch) {
            if (isset($branch['properties']['results'])) {
                $withResults = $branch;
                break;
            }
        }
        $this->assertNotNull($withResults, 'search schema has no results property');
        $results = $withResults['properties']['results'];
        $this->assertSame('object', $results['items']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['type']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['title']['type'] ?? null);
        $this->assertSame('string', $results['items']['properties']['slug']['type'] ?? null);
    }
}
