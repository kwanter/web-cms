<?php

declare(strict_types=1);

/**
 * Signs a release artifact digest (Ed25519) and immediately verifies the
 * signature it produced. The previous inline workflow version signed the
 * empty string because the digest never reached the PHP child process via
 * getenv() (regression shipped since v1.6.1).
 *
 * Usage:
 *   SIGNING_KEY=<base64 secret key> EXPECTED_PUBLIC_KEY=<base64 public key> \
 *     php ops/scripts/sign-release-digest.php <64-hex sha256>
 *   php ops/scripts/sign-release-digest.php --self-test
 *
 * Output: base64 signature on stdout. Exit: 0 ok, 1 error, 2 usage.
 *
 * The expected key is REQUIRED: the tool refuses to produce an unpaired
 * signature (fail-closed by default, not just at the workflow layer).
 */

function signReleaseDigest(string $digestHex, string $signingKeyB64, string $expectedPublicKeyB64): string
{
    if (preg_match('/\A[0-9a-f]{64}\z/i', $digestHex) !== 1) {
        throw new RuntimeException('Invalid SHA-256 digest: expected 64 hex characters.');
    }

    $secretKey = base64_decode($signingKeyB64, true);
    if ($secretKey === false || strlen($secretKey) !== SODIUM_CRYPTO_SIGN_SECRETKEYBYTES) {
        throw new RuntimeException('Invalid signing key: expected '.SODIUM_CRYPTO_SIGN_SECRETKEYBYTES.' bytes.');
    }

    $publicKey = sodium_crypto_sign_publickey_from_secretkey($secretKey);

    if ($expectedPublicKeyB64 === '') {
        throw new RuntimeException('EXPECTED_PUBLIC_KEY is required — refusing to sign with an unpaired key.');
    }
    $expected = base64_decode($expectedPublicKeyB64, true);
    if ($expected === false || strlen($expected) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES) {
        throw new RuntimeException('Invalid expected public key.');
    }
    if (! hash_equals($publicKey, $expected)) {
        throw new RuntimeException('Signing key does not match EXPECTED_PUBLIC_KEY — refusing to sign.');
    }

    $hash = hex2bin($digestHex);
    if ($hash === false) {
        throw new RuntimeException('Invalid SHA-256 digest.');
    }

    $signature = sodium_crypto_sign_detached($hash, $secretKey);

    // Post-sign verification: catches wrong-message signing bugs.
    if (! sodium_crypto_sign_verify_detached($signature, $hash, $publicKey)) {
        throw new RuntimeException('Post-sign verification failed.');
    }

    return base64_encode($signature);
}

function releaseSignerAssertThrows(callable $fn, string $label): void
{
    try {
        $fn();
    } catch (RuntimeException) {
        return;
    }

    throw new RuntimeException('Self-test failed: '.$label);
}

function releaseSignerSelfTest(): void
{
    $keypair = sodium_crypto_sign_keypair();
    $secretKeyB64 = base64_encode(sodium_crypto_sign_secretkey($keypair));
    $publicKeyB64 = base64_encode(sodium_crypto_sign_publickey($keypair));
    $digest = hash('sha256', 'graphify');

    $signature = signReleaseDigest($digest, $secretKeyB64, $publicKeyB64);

    $raw = base64_decode($signature, true);
    if ($raw === false || strlen($raw) !== SODIUM_CRYPTO_SIGN_BYTES) {
        throw new RuntimeException('Self-test failed: signature has wrong size.');
    }
    if (! sodium_crypto_sign_verify_detached($raw, hex2bin($digest), sodium_crypto_sign_publickey($keypair))) {
        throw new RuntimeException('Self-test failed: signature does not verify.');
    }

    foreach (['', 'abc', str_repeat('z', 64), substr($digest, 0, 63)] as $bad) {
        releaseSignerAssertThrows(
            fn () => signReleaseDigest($bad, $secretKeyB64, $publicKeyB64),
            'bad digest accepted: '.var_export($bad, true),
        );
    }

    releaseSignerAssertThrows(
        fn () => signReleaseDigest($digest, $secretKeyB64, ''),
        'empty expected key accepted',
    );

    $otherPair = sodium_crypto_sign_keypair();
    releaseSignerAssertThrows(
        fn () => signReleaseDigest($digest, $secretKeyB64, base64_encode(sodium_crypto_sign_publickey($otherPair))),
        'mismatched public key accepted',
    );

    echo "sign-release-digest self-test OK\n";
}

// CLI entrypoint only when executed directly (the phpunit test requires this
// file and calls the functions above).
if (PHP_SAPI === 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    try {
        if (($argv[1] ?? null) === '--self-test' && $argc === 2) {
            releaseSignerSelfTest();
            exit(0);
        }

        if ($argc !== 2) {
            fwrite(STDERR, "Usage: SIGNING_KEY=... php sign-release-digest.php <64-hex-sha256> | --self-test\n");
            exit(2);
        }

        // Fail-closed pairing: the tool refuses to sign unless the caller
        // supplies the expected public key (the release workflow guarantees
        // it and exits 1 when the repository variable is absent).
        // NOTE: compare against false explicitly — `?:` would silently drop
        // the non-empty value "0" and skip pairing validation.
        $expectedPublicKey = getenv('EXPECTED_PUBLIC_KEY');
        if (! is_string($expectedPublicKey) || $expectedPublicKey === '') {
            fwrite(STDERR, 'sign-release-digest: EXPECTED_PUBLIC_KEY is required — refusing to sign with an unpaired key.'."\n");
            exit(1);
        }
        $signature = signReleaseDigest(
            $argv[1],
            (string) getenv('SIGNING_KEY'),
            $expectedPublicKey,
        );
        echo $signature, PHP_EOL;
    } catch (Throwable $e) {
        fwrite(STDERR, 'sign-release-digest: '.$e->getMessage()."\n");
        exit(1);
    }
}
