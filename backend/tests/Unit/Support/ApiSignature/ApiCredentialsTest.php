<?php

declare(strict_types=1);

namespace Tests\Unit\Support\ApiSignature;

use App\Support\ApiSignature\ApiCredentials;
use PHPUnit\Framework\TestCase;

class ApiCredentialsTest extends TestCase
{
    public function test_accepts_exact_64_hex(): void
    {
        $hex = str_repeat('ab', 32);
        $this->assertTrue(ApiCredentials::isValidHexSecret($hex));
    }

    public function test_rejects_non_hex_and_wrong_length(): void
    {
        $this->assertFalse(ApiCredentials::isValidHexSecret('short'));
        $this->assertFalse(ApiCredentials::isValidHexSecret(str_repeat('g', 64)));
        $this->assertFalse(ApiCredentials::isValidHexSecret(null));
        $this->assertFalse(ApiCredentials::isValidHexSecret(''));
    }

    public function test_pair_must_differ_when_both_present(): void
    {
        $hex = str_repeat('ab', 32);
        $errors = ApiCredentials::validatePair($hex, $hex, true);
        $this->assertNotEmpty($errors);
    }

    public function test_pair_valid_when_distinct(): void
    {
        $a = str_repeat('ab', 32);
        $b = str_repeat('cd', 32);
        $this->assertSame([], ApiCredentials::validatePair($a, $b, true));
    }
}
