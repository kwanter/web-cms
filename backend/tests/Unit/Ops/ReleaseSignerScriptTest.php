<?php

declare(strict_types=1);

namespace Tests\Unit\Ops;

use PHPUnit\Framework\TestCase;
use RuntimeException;

class ReleaseSignerScriptTest extends TestCase
{
    public static function setUpBeforeClass(): void
    {
        $script = dirname(__DIR__, 4).'/ops/scripts/sign-release-digest.php';
        self::assertFileExists($script, 'sign-release-digest.php must exist');
        require_once $script;
    }

    public function test_it_signs_and_verifies_a_valid_digest(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));
        $public = base64_encode(sodium_crypto_sign_publickey($keypair));
        $digest = hash('sha256', 'release-candidate');

        $signature = \signReleaseDigest($digest, $secret, $public);

        $raw = base64_decode($signature, true);
        $this->assertNotFalse($raw);
        $this->assertSame(SODIUM_CRYPTO_SIGN_BYTES, strlen($raw));
        $this->assertTrue(sodium_crypto_sign_verify_detached($raw, hex2bin($digest), base64_decode($public)));
    }

    public function test_it_rejects_invalid_digests(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));
        $public = base64_encode(sodium_crypto_sign_publickey($keypair));

        foreach (['', 'abc', str_repeat('z', 64), substr(hash('sha256', 'x'), 0, 63), str_repeat('0', 65)] as $bad) {
            try {
                \signReleaseDigest($bad, $secret, $public);
                $this->fail('Invalid digest accepted: '.var_export($bad, true));
            } catch (RuntimeException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function test_it_rejects_a_key_mismatched_with_expected_public_key(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $otherPair = sodium_crypto_sign_keypair();

        $this->expectException(RuntimeException::class);

        \signReleaseDigest(
            hash('sha256', 'x'),
            base64_encode(sodium_crypto_sign_secretkey($keypair)),
            base64_encode(sodium_crypto_sign_publickey($otherPair)),
        );
    }

    public function test_it_rejects_an_empty_expected_public_key(): void
    {
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));

        $this->expectException(RuntimeException::class);

        \signReleaseDigest(hash('sha256', 'x'), $secret, '');
    }

    public function test_cli_signs_argv_supplied_digest(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        $script = dirname(__DIR__, 4).'/ops/scripts/sign-release-digest.php';
        $keypair = sodium_crypto_sign_keypair();
        $secret = base64_encode(sodium_crypto_sign_secretkey($keypair));
        $publicB64 = base64_encode(sodium_crypto_sign_publickey($keypair));
        $public = base64_decode($publicB64);
        $digest = hash('sha256', 'argv-wired-digest');

        // End-to-end through the real CLI: the digest must travel via $argv
        // (not getenv) — the exact bug class this script exists to prevent.
        // Both inputs are set explicitly so an exported local environment
        // cannot leak into the child and flip the result either way.
        $cmd = sprintf(
            'EXPECTED_PUBLIC_KEY=%s SIGNING_KEY=%s %s %s %s 2>&1',
            escapeshellarg($publicB64),
            escapeshellarg($secret),
            escapeshellarg(PHP_BINARY),
            escapeshellarg($script),
            escapeshellarg($digest)
        );
        exec($cmd, $output, $code);

        $this->assertSame(0, $code, implode("\n", $output));
        $signature = base64_decode(trim(implode("\n", $output)), true);
        $this->assertNotFalse($signature);
        $this->assertTrue(sodium_crypto_sign_verify_detached($signature, hex2bin($digest), $public));

        // Without the expected key the child must refuse, even with a valid
        // signing key — the fail-closed pairing contract.
        $noKeyCmd = sprintf(
            'EXPECTED_PUBLIC_KEY= SIGNING_KEY=%s %s %s %s 2>&1',
            escapeshellarg($secret),
            escapeshellarg(PHP_BINARY),
            escapeshellarg($script),
            escapeshellarg($digest)
        );
        exec($noKeyCmd, $noKeyOutput, $noKeyCode);

        $this->assertSame(1, $noKeyCode, implode("\n", $noKeyOutput));
        $this->assertStringContainsString('EXPECTED_PUBLIC_KEY', implode("\n", $noKeyOutput));
    }

    public function test_self_test_mode_exits_zero(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        $script = dirname(__DIR__, 4).'/ops/scripts/sign-release-digest.php';
        exec(escapeshellarg(PHP_BINARY).' '.escapeshellarg($script).' --self-test 2>&1', $output, $code);

        $this->assertSame(0, $code, implode("\n", $output));
    }
}
