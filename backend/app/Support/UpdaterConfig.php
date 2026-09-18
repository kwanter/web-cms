<?php

declare(strict_types=1);

namespace App\Support;

/**
 * Validity gate for the self-updater configuration (TICKET-12).
 *
 * The 2026-09-18 audit (TICKET-02) found production in a bricked state:
 * UPDATER_ENABLED=true but no working install path (both v2 and legacy
 * disabled) and no signing/nonce keys. Any install attempt would fail closed
 * at ArtifactVerifier and ReleaseInstaller — the updater was "on" but could
 * not install anything, and nothing surfaced that until you tried.
 *
 * Per ADR-005 (Decision A) V2 is the single supported path and legacy is
 * retired. This class encodes the invariant that must hold whenever the
 * updater is enabled, so `updater:doctor` and a production boot assertion can
 * make the bricked state impossible to ship.
 *
 * Reads only config() (never env()) so it stays correct after
 * `php artisan config:cache`.
 */
final class UpdaterConfig
{
    /** Ed25519 public key length in bytes (SODIUM_CRYPTO_SIGN_PUBLICKEYBYTES). */
    private const ED25519_PUBLIC_KEY_BYTES = 32;

    public static function enabled(): bool
    {
        return (bool) config('updater.enabled', false);
    }

    public static function v2Enabled(): bool
    {
        return (bool) config('updater.v2_enabled', true);
    }

    public static function legacyEnabled(): bool
    {
        return (bool) config('updater.legacy_enabled', false);
    }

    public static function signingPublicKey(): string
    {
        return (string) config('updater.release_signing_public_key', '');
    }

    public static function nonceHmacKey(): string
    {
        return (string) config('updater.v2.nonce.session_hmac_key', '');
    }

    public static function nonceCacheStore(): string
    {
        return (string) config('updater.v2.nonce.cache_store', '');
    }

    public static function githubRepo(): string
    {
        return (string) config('updater.github_repo', '');
    }

    /**
     * True when the configured Ed25519 signing public key is present and the
     * correct length. Mirrors ArtifactVerifier::verifySignature's key check.
     */
    public static function signingKeyIsValid(): bool
    {
        $key = self::signingPublicKey();
        if ($key === '') {
            return false;
        }

        $decoded = base64_decode($key, true);

        return $decoded !== false && strlen($decoded) === self::ED25519_PUBLIC_KEY_BYTES;
    }

    /**
     * Validate the updater configuration. Returns human-readable error strings;
     * an empty list means the config is coherent.
     *
     * When the updater is DISABLED, there is nothing to validate — a disabled
     * updater with empty keys is a perfectly valid non-updating deployment.
     * Every check below only matters once the updater is enabled.
     *
     * @param  bool  $isProduction  Apply production-only rules (cache store).
     * @return array<int, string>
     */
    public static function validate(bool $isProduction = true): array
    {
        if (! self::enabled()) {
            return [];
        }

        $errors = [];

        // 1. A working install path must exist. Per ADR-005 legacy is retired,
        //    so V2 must be enabled. enabled + no v2 + no legacy = bricked: an
        //    install fails closed at ReleaseInstaller.
        if (! self::v2Enabled()) {
            if (self::legacyEnabled()) {
                $errors[] = 'UPDATER_LEGACY_ENABLED=true but the legacy in-place path is retired (ADR-005). Set UPDATER_V2_ENABLED=true and remove the legacy override.';
            } else {
                $errors[] = 'Updater is enabled but no install path is active: UPDATER_V2_ENABLED is false and legacy is retired. Any install would fail closed. Set UPDATER_V2_ENABLED=true.';
            }
        }

        // 2. Release signing key required + well-formed while enabled.
        //    ArtifactVerifier refuses checksum-only verification when enabled.
        if (self::signingPublicKey() === '') {
            $errors[] = 'UPDATER_RELEASE_SIGNING_PUBLIC_KEY is not set. Required while the updater is enabled — checksum-only verification is refused. Generate an Ed25519 keypair (see config/updater.php) and set the base64 public key.';
        } elseif (! self::signingKeyIsValid()) {
            $errors[] = 'UPDATER_RELEASE_SIGNING_PUBLIC_KEY is malformed: expected a base64-encoded 32-byte Ed25519 public key.';
        }

        // 3. Nonce session HMAC key required for the cutover flow. Without it
        //    NonceAuthority throws and no cutover can complete.
        if (self::nonceHmacKey() === '') {
            $errors[] = 'UPDATER_V2_NONCE_SESSION_HMAC_KEY is not set. Required for the cutover nonce flow (no APP_KEY fallback). Generate with: php artisan tinker --execute="echo bin2hex(random_bytes(32));"';
        }

        // 4. Production nonce rate limits must use the database cache store.
        if ($isProduction && self::nonceCacheStore() !== 'database') {
            $errors[] = 'UPDATER_V2_NONCE_CACHE_STORE must be "database" in production (got "'.self::nonceCacheStore().'"). Redis/Memcached/DynamoDB/file/array are rejected by NonceAuthority.';
        }

        // 5. A download source must be configured.
        if (self::githubRepo() === '') {
            $errors[] = 'UPDATER_GITHUB_REPO is not set; the updater has no release source.';
        }

        return $errors;
    }
}
