<?php

namespace WebCms\Updater;

use PharData;

class ArtifactVerifier
{
    public function verifyChecksum(string $path, string $checksumText): string
    {
        preg_match('/[a-fA-F0-9]{64}/', $checksumText, $m);
        $expected = strtolower($m[0] ?? '');
        $actual = hash_file('sha256', $path);
        if ($expected === '' || ! hash_equals($expected, $actual)) {
            throw new UpdaterException('Artifact checksum mismatch.');
        }

        return $actual;
    }

    /**
     * Verify the Ed25519 signature on the SHA-256 hash of the artifact.
     *
     * Signs the 32-byte hash (not the full artifact) so verification works
     * within cPanel's 128M memory limit. Fail-closed: when the updater is
     * enabled, an empty signing key is rejected — SHA-256 alone proves
     * integrity, not authenticity. The check is skipped only when the
     * updater itself is disabled (tests, non-updater deployments).
     *
     * @param  string  $sha256Hash  Hex-encoded SHA-256 (from verifyChecksum)
     * @param  string  $signature  Base64-encoded Ed25519 signature
     *
     * @throws UpdaterException When the signature is invalid, the key is
     *                          misconfigured, or the key is missing while
     *                          the updater is enabled.
     */
    public function verifySignature(string $sha256Hash, string $signature): void
    {
        $publicKeyB64 = (string) config('updater.release_signing_public_key', '');

        // Fail closed: an enabled updater without a signing key would silently
        // downgrade to checksum-only verification. Only a disabled updater may skip.
        if ($publicKeyB64 === '') {
            if (config('updater.enabled')) {
                throw new UpdaterException(
                    'release signing key required — set UPDATER_RELEASE_SIGNING_PUBLIC_KEY. '
                    .'Checksum-only verification is not permitted while the updater is enabled.'
                );
            }

            return;
        }

        $publicKey = base64_decode($publicKeyB64, true);
        if ($publicKey === false || strlen($publicKey) !== SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES) {
            throw new UpdaterException(
                'Invalid release signing public key: expected '.SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES
                .' bytes, got '.(is_string($publicKey) ? strlen($publicKey) : 0).'.'
            );
        }

        $sig = base64_decode($signature, true);
        if ($sig === false || strlen($sig) !== SODIUM_CRYPTO_SIGN_BYTES) {
            throw new UpdaterException('Invalid signature format: expected '.SODIUM_CRYPTO_SIGN_BYTES.' bytes.');
        }

        $hash = @hex2bin($sha256Hash);
        if ($hash === false || strlen($hash) !== 32) {
            throw new UpdaterException('Invalid SHA-256 hash for signature verification.');
        }

        if (! sodium_crypto_sign_verify_detached($sig, $hash, $publicKey)) {
            throw new UpdaterException(
                'Release signature verification FAILED — artifact may be compromised. Refusing to install.'
            );
        }
    }

    public function assertTarSafe(string $path): void
    {
        try {
            $tar = new PharData($path);
        } catch (\Throwable $e) {
            throw new UpdaterException('Invalid tar archive: '.$e->getMessage());
        }
        // NB: the name check below is best-effort — PharData normalizes `..`
        // away when reading, so it can only catch leading-/ and literal ../ in
        // names PharData preserves. The operative UPD-C1 defense is the
        // member-type rejection in assertNoUnsafeMemberTypes() plus GNU tar's
        // own stripping of `../`/absolute names at extraction time.
        foreach (new \RecursiveIteratorIterator($tar) as $file) {
            $name = str_replace('\\', '/', (string) $file->getPathName());
            if (str_contains($name, '../') || str_starts_with($name, '/') || preg_match('#(^|/)\.\.($|/)#', $name)) {
                throw new UpdaterException("Unsafe archive path: {$name}");
            }
        }

        // AUD-20 (UPD-C1): reject non-regular members via the tar type flag.
        // GNU tar resolves later members through an already-extracted symlink,
        // so a link/char/block/fifo member lets the archive write outside the
        // staging root even when every name is lexically safe.
        $this->assertNoUnsafeMemberTypes($path);
    }

    /**
     * TICKET-04: prove the routing manifest is authentic.
     *
     * The updater fetches manifest.json as a SEPARATE (unsigned) release asset
     * and uses it to decide eligibility and the install path. The tarball also
     * embeds manifest.json, and the tarball's SHA-256 is Ed25519-signed — so the
     * embedded copy is authenticated once verifyChecksum + verifySignature have
     * passed. This method extracts the embedded manifest.json from the verified
     * artifact and asserts it matches (canonically) the manifest that drove
     * routing. A mismatch means the separate asset was tampered with; abort
     * before any install/mutation.
     *
     * Must be called ONLY after verifyChecksum + verifySignature have passed for
     * $path, so the bytes read here are trusted.
     *
     * @param  array<string, mixed>  $routingManifest  The manifest the updater
     *                                                  decoded from the release asset.
     *
     * @throws UpdaterException When the artifact has no manifest, it is invalid
     *                          JSON, or it differs from the routing manifest.
     */
    public function verifyManifestMatchesArtifact(string $path, array $routingManifest): void
    {
        try {
            $tar = new PharData($path);
        } catch (\Throwable $e) {
            throw new UpdaterException('Invalid tar archive: '.$e->getMessage());
        }

        if (! isset($tar['manifest.json'])) {
            throw new UpdaterException(
                'Signed artifact does not contain manifest.json; cannot authenticate the routing manifest. Refusing to install.'
            );
        }

        $embeddedRaw = $tar['manifest.json']->getContent();
        try {
            $embedded = json_decode($embeddedRaw, true, 512, JSON_THROW_ON_ERROR);
        } catch (\JsonException $e) {
            throw new UpdaterException('Embedded manifest.json is not valid JSON: '.$e->getMessage());
        }

        if (! is_array($embedded)) {
            throw new UpdaterException('Embedded manifest.json is not a JSON object; refusing to install.');
        }

        if ($this->canonicalize($embedded) !== $this->canonicalize($routingManifest)) {
            throw new UpdaterException(
                'Release manifest does not match the signed artifact manifest; the manifest asset may be compromised. Refusing to install.'
            );
        }
    }

    /**
     * Recursively key-sort a decoded JSON structure so two manifests that
     * differ only in key order compare equal. Values (including numeric types)
     * are preserved exactly for a strict semantic comparison.
     *
     * @param  mixed  $value
     * @return mixed
     */
    private function canonicalize(mixed $value): mixed
    {
        if (! is_array($value)) {
            return $value;
        }

        $out = [];
        foreach ($value as $k => $v) {
            $out[$k] = $this->canonicalize($v);
        }

        // Sort associative keys; preserve list order (lists are semantically
        // ordered, e.g. migration_inventory).
        if (! array_is_list($out)) {
            ksort($out);
        }

        return $out;
    }

    /**
     * Uses exec('tar -tvf') when available (most thorough). Falls back to
     * a pure-PHP tar-header scan when exec() is disabled — common on
     * cPanel shared hosting, which is the production target.
     */
    private function assertNoUnsafeMemberTypes(string $path): void
    {
        if (function_exists('exec')) {
            $this->assertNoUnsafeMemberTypesViaExec($path);

            return;
        }

        $this->assertNoUnsafeMemberTypesViaHeader($path);
    }

    private function assertNoUnsafeMemberTypesViaExec(string $path): void
    {
        $listing = [];
        exec('tar -tvf '.escapeshellarg($path).' 2>&1', $listing, $code);
        if ($code !== 0) {
            throw new UpdaterException('Unable to list tar members for safety check.');
        }

        foreach ($listing as $line) {
            if (preg_match('/^([bclpsD])/', $line, $m)) {
                throw new UpdaterException("Unsafe archive member type '{$m[1]}': {$line}");
            }
        }
    }

    /**
     * Pure-PHP tar member-type check for hosts where exec() is disabled.
     * Reads USTAR/PAX header blocks: type flag is the byte at offset 156.
     * Regular file = '0' or "\0", dir = '5". Anything else (symlink,
     * hardlink, char/block dev, FIFO) is rejected.
     */
    private function assertNoUnsafeMemberTypesViaHeader(string $path): void
    {
        $fh = @fopen($path, 'rb');
        if ($fh === false) {
            throw new UpdaterException('Cannot open artifact for tar header scan.');
        }

        try {
            // Sequential chunked scan: read 64KB windows and walk 512-byte
            // header blocks in memory, consuming member data by length. Never
            // fseek per member — each seek flushes the stdio buffer, turning
            // a node_modules-heavy release tarball into ~50k syscalls.
            $buffer = '';
            $headerPending = true;
            $skipBytes = 0;

            while (true) {
                // Drain the buffered window before asking the stream for more,
                // so a small archive that fits one chunk is fully scanned even
                // though the stream hits EOF on the next fread.
                if ($headerPending && strlen($buffer) >= 512) {
                    $header = substr($buffer, 0, 512);
                    $buffer = substr($buffer, 512);

                    if (trim($header, "\0") === '') {
                        return; // end-of-archive marker
                    }

                    $typeFlag = $header[156];
                    // Safe types: regular file ('0', "\0"), directory ('5'),
                    // PAX extended headers ('x' local, 'g' global — metadata only).
                    if (! in_array($typeFlag, ['0', "\0", '5', 'x', 'g'], true)) {
                        $name = rtrim(substr($header, 0, 100), "\0");
                        throw new UpdaterException(
                            "Unsafe archive member type '{$typeFlag}' (0x".bin2hex($typeFlag)."): {$name}"
                        );
                    }

                    // Size is octal at offset 124, 12 bytes; data is padded to
                    // a 512-byte boundary.
                    $sizeField = trim(substr($header, 124, 12), "\0 ");
                    $size = octdec($sizeField ?: '0');
                    $skipBytes = $size + ((512 - ($size % 512)) % 512);
                    $headerPending = $skipBytes === 0; // zero-length member: next block is already a header

                    continue;
                }

                if (! $headerPending && $skipBytes > 0 && $buffer !== '') {
                    $take = min($skipBytes, strlen($buffer));
                    $buffer = substr($buffer, $take);
                    $skipBytes -= $take;
                    if ($skipBytes === 0) {
                        $headerPending = true;
                    }

                    continue;
                }

                if (! $headerPending && $skipBytes === 0) {
                    $headerPending = true;

                    continue;
                }

                // Blocked on data: refill from the stream.
                $chunk = fread($fh, 65536);
                if ($chunk === false || $chunk === '') {
                    break;
                }
                $buffer .= $chunk;
            }
        } finally {
            fclose($fh);
        }
    }
}
