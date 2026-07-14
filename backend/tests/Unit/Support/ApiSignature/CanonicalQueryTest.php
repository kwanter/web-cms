<?php

declare(strict_types=1);

namespace Tests\Unit\Support\ApiSignature;

use App\Support\ApiSignature\CanonicalQuery;
use App\Support\ApiSignature\MalformedQueryException;
use PHPUnit\Framework\TestCase;

class CanonicalQueryTest extends TestCase
{
    /**
     * @return array<string, mixed>
     */
    private function fixtures(): array
    {
        // backend/tests/Unit/Support/ApiSignature -> monorepo root is 5 levels up
        $path = realpath(__DIR__.'/../../../../../fixtures/api-signature/canonical-query.json');
        $this->assertNotFalse($path, 'Shared fixture file must exist at monorepo fixtures/api-signature/');
        $json = file_get_contents($path);
        $this->assertNotFalse($json);

        return json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    }

    public function test_canonical_query_matches_shared_fixtures(): void
    {
        $fixtures = $this->fixtures();
        foreach ($fixtures['cases'] as $case) {
            if ($case['valid']) {
                $actual = CanonicalQuery::canonicalize($case['raw_query']);
                $this->assertSame(
                    $case['expected'],
                    $actual,
                    "Case {$case['id']} failed",
                );
            } else {
                try {
                    CanonicalQuery::canonicalize($case['raw_query']);
                    $this->fail("Case {$case['id']} should have thrown");
                } catch (MalformedQueryException $e) {
                    $this->assertSame($case['error'], $e->getMessage());
                }
            }
        }
    }
}
