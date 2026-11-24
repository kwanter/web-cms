<?php

namespace Tests\Feature\Updater;

use Illuminate\Support\Facades\File;
use Tests\TestCase;
use WebCms\Updater\ArtifactVerifier;
use WebCms\Updater\UpdaterException;

class ArtifactVerifierSecurityTest extends TestCase
{
    private string $dir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->dir = sys_get_temp_dir().'/aud-av-'.bin2hex(random_bytes(4));
        File::ensureDirectoryExists($this->dir);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->dir);
        parent::tearDown();
    }

    public function test_rejects_symlink_member(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        symlink('payload.txt', $this->dir.'/link.txt');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt link.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive member type');

        (new ArtifactVerifier)->assertTarSafe($this->dir.'/a.tar');
    }

    public function test_accepts_regular_members(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->addToAssertionCount(1);
        (new ArtifactVerifier)->assertTarSafe($this->dir.'/a.tar');
    }

    public function test_header_scanner_catches_symlink_without_exec(): void
    {
        // Create a real tar with a symlink entry (exec available in test env).
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        symlink('payload.txt', $this->dir.'/link.txt');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt link.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        // Test the pure-PHP fallback scanner directly (the code path that
        // runs on cPanel hosts where exec() is disabled).
        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive member type');
        $method->invoke($verifier, $this->dir.'/a.tar');
    }

    public function test_header_scanner_accepts_regular_only_tar(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        mkdir($this->dir.'/subdir');
        file_put_contents($this->dir.'/subdir/nested.txt', 'world');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf a.tar payload.txt subdir 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        // Should NOT throw — regular files + directory are safe types.
        $method->invoke($verifier, $this->dir.'/a.tar');
        $this->addToAssertionCount(1);
    }

    public function test_header_scanner_accepts_regular_only_tar_gz(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        mkdir($this->dir.'/subdir');
        file_put_contents($this->dir.'/subdir/nested.txt', 'world');

        exec('cd '.escapeshellarg($this->dir).' && tar -czf a.tar.gz payload.txt subdir 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        $method->invoke($verifier, $this->dir.'/a.tar.gz');
        $this->addToAssertionCount(1);
    }

    public function test_header_scanner_catches_symlink_in_tar_gz_without_exec(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        symlink('payload.txt', $this->dir.'/link.txt');

        exec('cd '.escapeshellarg($this->dir).' && tar -czf a.tar.gz payload.txt link.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive member type');
        $method->invoke($verifier, $this->dir.'/a.tar.gz');
    }

    public function test_rejects_hardlink_member(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        link($this->dir.'/payload.txt', $this->dir.'/hardlink.txt');

        exec('cd '.escapeshellarg($this->dir).' && tar -cf hardlink.tar payload.txt hardlink.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Unsafe archive member type');

        (new ArtifactVerifier)->assertTarSafe($this->dir.'/hardlink.tar');
    }

    public function test_header_scanner_catches_hardlink_in_tar_gz_without_exec(): void
    {
        $tarGz = $this->dir.'/hardlink.tar.gz';
        file_put_contents($tarGz, $this->buildTarGz([
            ['name' => 'payload.txt', 'type' => '0', 'data' => 'hello'],
            ['name' => 'hardlink.txt', 'type' => '1', 'data' => ''],
        ]));

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage("Unsafe archive member type '1'");
        $method->invoke($verifier, $tarGz);
    }

    public function test_header_scanner_accepts_gnu_longname_in_tar_gz(): void
    {
        $tarGz = $this->dir.'/longname.tar.gz';
        file_put_contents($tarGz, $this->buildTarGz([
            ['name' => '././@LongLink', 'type' => 'L', 'data' => str_repeat('a/', 60).'file.txt'."\0"],
            ['name' => str_repeat('a/', 49).'f', 'type' => '0', 'data' => 'hello'],
        ]));

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');
        $method->invoke($verifier, $tarGz);
        $this->addToAssertionCount(1);
    }

    public function test_header_scanner_rejects_malformed_size_and_truncated_stream(): void
    {
        $badSizeGz = $this->dir.'/badsize.tar.gz';
        file_put_contents($badSizeGz, $this->buildTarGz([
            ['name' => 'bad.txt', 'type' => '0', 'data' => '', 'sizeOverride' => 'zzzzzz'],
        ]));

        $verifier = new ArtifactVerifier;
        $method = new \ReflectionMethod($verifier, 'assertNoUnsafeMemberTypesViaHeader');

        try {
            $method->invoke($verifier, $badSizeGz);
            $this->fail('Expected UpdaterException for malformed size header.');
        } catch (UpdaterException $e) {
            $this->assertStringContainsString('Invalid tar member size', $e->getMessage());
        }

        $truncatedGz = $this->dir.'/truncated.tar.gz';
        file_put_contents($truncatedGz, $this->buildTarGz([
            ['name' => 'payload.txt', 'type' => '0', 'data' => 'hello'],
        ], omitTrailer: true));

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Truncated or malformed tar archive');
        $method->invoke($verifier, $truncatedGz);
    }

    /**
     * @param  list<array{name: string, type: string, data: string, sizeOverride?: string}>  $entries
     */
    private function buildTarGz(array $entries, bool $omitTrailer = false): string
    {
        $tar = '';
        foreach ($entries as $entry) {
            $data = $entry['data'];
            $sizeOctal = $entry['sizeOverride'] ?? str_pad(decoct(strlen($data)), 11, '0', STR_PAD_LEFT);
            $header = str_pad(substr($entry['name'], 0, 100), 100, "\0")
                ."0000644\0"
                ."0000000\0"
                ."0000000\0"
                .str_pad(substr($sizeOctal, 0, 11), 11, '0', STR_PAD_LEFT)."\0"
                ."00000000000\0"
                .'        '
                .$entry['type']
                .str_repeat("\0", 100)
                ."ustar\0"
                .'00'
                .str_repeat("\0", 247);

            $checksum = 0;
            for ($i = 0; $i < 512; $i++) {
                $checksum += ord($header[$i]);
            }
            $checksumField = str_pad(decoct($checksum), 6, '0', STR_PAD_LEFT)."\0 ";
            $header = substr_replace($header, $checksumField, 148, 8);
            $tar .= $header;

            if ($data !== '') {
                $pad = (512 - (strlen($data) % 512)) % 512;
                $tar .= $data.str_repeat("\0", $pad);
            }
        }

        if (! $omitTrailer) {
            $tar .= str_repeat("\0", 1024);
        }

        return (string) gzencode($tar);
    }

    public function test_verify_signature_skips_when_no_key_configured(): void
    {
        config(['updater.enabled' => false, 'updater.release_signing_public_key' => '']);
        $verifier = new ArtifactVerifier;

        // Should not throw — disabled updater, backward-compat skip.
        $verifier->verifySignature(str_repeat('a', 64), 'invalid-signature');
        $this->addToAssertionCount(1);
    }

    public function test_verify_signature_fails_closed_when_enabled_without_key(): void
    {
        config(['updater.enabled' => true, 'updater.release_signing_public_key' => '']);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('release signing key required');

        (new ArtifactVerifier)->verifySignature(str_repeat('a', 64), 'invalid-signature');
    }

    public function test_verify_signature_accepts_valid_signature(): void
    {
        $kp = \sodium_crypto_sign_keypair();
        $publicKey = base64_encode(\sodium_crypto_sign_publickey($kp));
        $secretKey = \sodium_crypto_sign_secretkey($kp);

        $hash = hash('sha256', 'artifact-content');
        $signature = base64_encode(\sodium_crypto_sign_detached(@hex2bin($hash), $secretKey));

        config(['updater.release_signing_public_key' => $publicKey]);

        $verifier = new ArtifactVerifier;
        $verifier->verifySignature($hash, $signature);
        $this->addToAssertionCount(1);
    }

    public function test_verify_signature_rejects_tampered_hash(): void
    {
        $kp = \sodium_crypto_sign_keypair();
        $publicKey = base64_encode(\sodium_crypto_sign_publickey($kp));
        $secretKey = \sodium_crypto_sign_secretkey($kp);

        $originalHash = hash('sha256', 'original-content');
        $tamperedHash = hash('sha256', 'tampered-content');
        $signature = base64_encode(\sodium_crypto_sign_detached(@hex2bin($originalHash), $secretKey));

        config(['updater.release_signing_public_key' => $publicKey]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('signature verification FAILED');

        $verifier = new ArtifactVerifier;
        $verifier->verifySignature($tamperedHash, $signature);
    }

    public function test_verify_signature_rejects_wrong_key(): void
    {
        $signingKp = \sodium_crypto_sign_keypair();
        $verifyingKp = \sodium_crypto_sign_keypair();
        $wrongPublicKey = base64_encode(\sodium_crypto_sign_publickey($verifyingKp));
        $secretKey = \sodium_crypto_sign_secretkey($signingKp);

        $hash = hash('sha256', 'artifact-content');
        $signature = base64_encode(\sodium_crypto_sign_detached(@hex2bin($hash), $secretKey));

        config(['updater.release_signing_public_key' => $wrongPublicKey]);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('signature verification FAILED');

        $verifier = new ArtifactVerifier;
        $verifier->verifySignature($hash, $signature);
    }

    public function test_verify_signature_rejects_invalid_key_config(): void
    {
        config(['updater.release_signing_public_key' => 'not-valid-base64!!!']);

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('Invalid release signing public key');

        $verifier = new ArtifactVerifier;
        $verifier->verifySignature(hash('sha256', 'x'), '');
    }

    // ── TICKET-04: manifest-vs-artifact authenticity ──────────────────────

    /**
     * Build a .tar.gz containing manifest.json (+ a payload) and return its path.
     *
     * @param  array<string, mixed>  $manifest
     */
    private function buildArtifactWithManifest(array $manifest): string
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec/tar unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        file_put_contents(
            $this->dir.'/manifest.json',
            json_encode($manifest, JSON_THROW_ON_ERROR),
        );

        exec(
            'cd '.escapeshellarg($this->dir).' && tar -czf artifact.tar.gz payload.txt manifest.json 2>&1',
            $out,
            $code,
        );
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        return $this->dir.'/artifact.tar.gz';
    }

    public function test_manifest_match_accepts_identical_manifest(): void
    {
        $manifest = ['version' => '2.0.0', 'package_kind' => 'combined', 'requires_updater_protocol' => 2];
        $artifact = $this->buildArtifactWithManifest($manifest);

        (new ArtifactVerifier)->verifyManifestMatchesArtifact($artifact, $manifest);
        $this->addToAssertionCount(1);
    }

    public function test_manifest_match_accepts_key_order_differences(): void
    {
        $embedded = ['version' => '2.0.0', 'package_kind' => 'combined', 'requires_updater_protocol' => 2];
        $artifact = $this->buildArtifactWithManifest($embedded);

        // Same data, different key order — canonicalization must treat as equal.
        $routing = ['requires_updater_protocol' => 2, 'package_kind' => 'combined', 'version' => '2.0.0'];

        (new ArtifactVerifier)->verifyManifestMatchesArtifact($artifact, $routing);
        $this->addToAssertionCount(1);
    }

    public function test_manifest_match_rejects_tampered_routing_manifest(): void
    {
        // The signed artifact ships a legacy manifest; the (unsigned) routing
        // manifest was swapped to steer into the two-phase path.
        $embedded = ['version' => '2.0.0'];
        $artifact = $this->buildArtifactWithManifest($embedded);

        $tampered = ['version' => '2.0.0', 'package_kind' => 'combined', 'requires_updater_protocol' => 2];

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('does not match the signed artifact manifest');

        (new ArtifactVerifier)->verifyManifestMatchesArtifact($artifact, $tampered);
    }

    public function test_manifest_match_rejects_missing_embedded_manifest(): void
    {
        if (! function_exists('exec')) {
            $this->markTestSkipped('exec/tar unavailable');
        }

        file_put_contents($this->dir.'/payload.txt', 'hello');
        exec('cd '.escapeshellarg($this->dir).' && tar -czf no-manifest.tar.gz payload.txt 2>&1', $out, $code);
        if ($code !== 0) {
            $this->markTestSkipped('tar unavailable');
        }

        $this->expectException(UpdaterException::class);
        $this->expectExceptionMessage('does not contain manifest.json');

        (new ArtifactVerifier)->verifyManifestMatchesArtifact($this->dir.'/no-manifest.tar.gz', ['version' => '2.0.0']);
    }
}
