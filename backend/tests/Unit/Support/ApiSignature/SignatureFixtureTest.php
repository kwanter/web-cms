<?php

declare(strict_types=1);

namespace Tests\Unit\Support\ApiSignature;

use App\Support\ApiSignature\CanonicalQuery;
use PHPUnit\Framework\TestCase;

/**
 * Both PHP and TypeScript independently compute HMACs and compare against
 * the same fixed expected digests in the language-neutral fixtures.
 */
class SignatureFixtureTest extends TestCase
{
    public function test_signature_fixtures_match_fixed_expected_hmac(): void
    {
        $path = realpath(__DIR__.'/../../../../../fixtures/api-signature/canonical-query.json');
        $this->assertNotFalse($path);
        $fixtures = json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);

        foreach ($fixtures['signature_cases'] as $case) {
            $this->assertArrayHasKey('expected_hmac', $case, $case['id']);
            $bodyHash = hash('sha256', $case['body']);
            if ($case['key_id'] === 'build-v1') {
                $canonicalQuery = CanonicalQuery::canonicalize($case['raw_query']);
                $stringToSign = implode('.', [
                    $case['timestamp'],
                    'build-v1',
                    strtoupper($case['method']),
                    $case['path'],
                    $canonicalQuery,
                    $bodyHash,
                ]);
            } else {
                $canonicalQuery = CanonicalQuery::canonicalize($case['raw_query']);
                $stringToSign = implode('.', [
                    $case['timestamp'],
                    strtoupper($case['method']),
                    $case['path'],
                    $canonicalQuery,
                    $bodyHash,
                ]);
            }
            $actual = hash_hmac('sha256', $stringToSign, $case['secret_hex']);
            $this->assertSame(
                $case['expected_hmac'],
                $actual,
                "PHP digest must match fixed expected_hmac for {$case['id']}",
            );
        }
    }

    public function test_mutating_canonical_field_differs_from_expected(): void
    {
        $path = realpath(__DIR__.'/../../../../../fixtures/api-signature/canonical-query.json');
        $this->assertNotFalse($path);
        $fixtures = json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR);
        $case = $fixtures['signature_cases'][0];
        $this->assertSame('build-v1', $case['key_id']);

        $bodyHash = hash('sha256', $case['body']);
        $canonicalQuery = CanonicalQuery::canonicalize($case['raw_query']);
        // Mutate path
        $mutated = implode('.', [
            $case['timestamp'],
            'build-v1',
            strtoupper($case['method']),
            $case['path'].'/mutated',
            $canonicalQuery,
            $bodyHash,
        ]);
        $actual = hash_hmac('sha256', $mutated, $case['secret_hex']);
        $this->assertNotSame($case['expected_hmac'], $actual);
    }
}
