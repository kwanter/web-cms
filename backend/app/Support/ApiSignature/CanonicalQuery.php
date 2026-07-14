<?php

declare(strict_types=1);

namespace App\Support\ApiSignature;

/**
 * Deterministic RFC 3986 query canonicalization for build-v1 signatures.
 *
 * Language-neutral contract (shared with TypeScript):
 * 1. read raw query as ordered key/value pairs without collapsing duplicates;
 * 2. percent-decode as UTF-8 and reject malformed percent encoding;
 * 3. RFC 3986 encode each key and value (%20 for spaces, uppercase hex);
 * 4. preserve empty values as key=;
 * 5. sort pairs by encoded key, then encoded value;
 * 6. preserve duplicate pairs and join with &;
 * 7. empty string when no query exists.
 */
final class CanonicalQuery
{
    /**
     * @throws MalformedQueryException
     */
    public static function canonicalize(?string $rawQuery): string
    {
        if ($rawQuery === null || $rawQuery === '') {
            return '';
        }

        // Leading '?' is not part of the raw query string.
        if (str_starts_with($rawQuery, '?')) {
            $rawQuery = substr($rawQuery, 1);
        }

        if ($rawQuery === '') {
            return '';
        }

        $pairs = [];
        foreach (explode('&', $rawQuery) as $segment) {
            if ($segment === '') {
                // Bare empty segment (e.g. "&&") is treated as an empty key
                // with empty value so round-trips stay deterministic.
                $pairs[] = ['', ''];

                continue;
            }

            $eqPos = strpos($segment, '=');
            if ($eqPos === false) {
                $rawKey = $segment;
                $rawValue = '';
            } else {
                $rawKey = substr($segment, 0, $eqPos);
                $rawValue = substr($segment, $eqPos + 1);
            }

            $pairs[] = [
                self::percentDecode($rawKey),
                self::percentDecode($rawValue),
            ];
        }

        $encoded = [];
        foreach ($pairs as [$key, $value]) {
            $encoded[] = [
                self::rfc3986Encode($key),
                self::rfc3986Encode($value),
            ];
        }

        usort($encoded, static function (array $a, array $b): int {
            $keyCmp = strcmp($a[0], $b[0]);
            if ($keyCmp !== 0) {
                return $keyCmp;
            }

            return strcmp($a[1], $b[1]);
        });

        $parts = [];
        foreach ($encoded as [$ek, $ev]) {
            $parts[] = $ek.'='.$ev;
        }

        return implode('&', $parts);
    }

    /**
     * @throws MalformedQueryException
     */
    private static function percentDecode(string $value): string
    {
        // Reject any % not followed by two hex digits (uppercase or lowercase).
        if (preg_match('/%(?![0-9A-Fa-f]{2})/', $value) === 1) {
            throw new MalformedQueryException('malformed_percent_encoding');
        }

        // Convert '+' to itself (literal plus) by pre-encoding before rawurldecode
        // so application/x-www-form-urlencoded plus-as-space never applies.
        $plusSafe = str_replace('+', '%2B', $value);
        $decoded = rawurldecode($plusSafe);

        // rawurldecode leaves invalid sequences alone, but we already rejected
        // malformed ones. Ensure UTF-8 validity of the result.
        if (! mb_check_encoding($decoded, 'UTF-8')) {
            throw new MalformedQueryException('malformed_percent_encoding');
        }

        return $decoded;
    }

    /**
     * RFC 3986 encode: unreserved chars pass through; everything else is
     * percent-encoded with uppercase hexadecimal digits. Space becomes %20.
     */
    private static function rfc3986Encode(string $value): string
    {
        $result = '';
        $length = strlen($value);
        for ($i = 0; $i < $length; $i++) {
            $char = $value[$i];
            $ord = ord($char);
            // unreserved = ALPHA / DIGIT / "-" / "." / "_" / "~"
            if (
                ($ord >= 0x41 && $ord <= 0x5A) // A-Z
                || ($ord >= 0x61 && $ord <= 0x7A) // a-z
                || ($ord >= 0x30 && $ord <= 0x39) // 0-9
                || $char === '-'
                || $char === '.'
                || $char === '_'
                || $char === '~'
            ) {
                $result .= $char;
            } else {
                $result .= sprintf('%%%02X', $ord);
            }
        }

        return $result;
    }
}
