<?php

declare(strict_types=1);

namespace App\Support\ApiSignature;

/**
 * Production credential rules for API_SHARED_SECRET and API_BUILD_SHARED_SECRET.
 * Each must be exactly 64 hexadecimal characters and the two must differ.
 */
final class ApiCredentials
{
    public const HEX_LENGTH = 64;

    public static function isValidHexSecret(mixed $value): bool
    {
        if (! is_string($value) || $value === '') {
            return false;
        }

        return (bool) preg_match('/^[0-9a-fA-F]{'.self::HEX_LENGTH.'}$/', $value);
    }

    /**
     * @return list<string> Human-readable violation codes (empty when valid).
     */
    public static function validatePair(mixed $runtime, mixed $build, bool $requireBuild): array
    {
        $errors = [];

        if (! self::isValidHexSecret($runtime)) {
            $errors[] = 'API_SHARED_SECRET must be exactly 64 hexadecimal characters.';
        }

        if ($requireBuild) {
            if (! self::isValidHexSecret($build)) {
                $errors[] = 'API_BUILD_SHARED_SECRET must be exactly 64 hexadecimal characters.';
            } elseif (
                self::isValidHexSecret($runtime)
                && is_string($runtime)
                && is_string($build)
                && hash_equals(strtolower($runtime), strtolower($build))
            ) {
                $errors[] = 'API_BUILD_SHARED_SECRET must differ from API_SHARED_SECRET.';
            }
        } elseif ($build !== null && $build !== '' && ! self::isValidHexSecret($build)) {
            // If a build secret is present in non-production, it must still be well-formed.
            $errors[] = 'API_BUILD_SHARED_SECRET must be exactly 64 hexadecimal characters when set.';
        } elseif (
            self::isValidHexSecret($runtime)
            && self::isValidHexSecret($build)
            && is_string($runtime)
            && is_string($build)
            && hash_equals(strtolower($runtime), strtolower($build))
        ) {
            $errors[] = 'API_BUILD_SHARED_SECRET must differ from API_SHARED_SECRET.';
        }

        return $errors;
    }
}
