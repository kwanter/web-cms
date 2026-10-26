<?php

namespace App\Support\Media;

/**
 * Confirms whether PNG or WebP bytes describe a single-frame (static) image
 * by walking container chunk headers only — no pixel decoding, no external
 * dependency. Anything the container does not fully and validly account for
 * is INDETERMINATE and must be rejected by callers, never treated as static.
 */
final class StaticImageInspector
{
    public const STATIC = 'static';

    public const ANIMATED = 'animated';

    public const INDETERMINATE = 'indeterminate';

    private const PNG_SIGNATURE = "\x89PNG\r\n\x1a\n";

    public function inspect(string $mime, string $bytes): string
    {
        return match ($mime) {
            'image/png' => $this->inspectPng($bytes),
            'image/webp' => $this->inspectWebp($bytes),
            default => self::INDETERMINATE,
        };
    }

    private function inspectPng(string $bytes): string
    {
        if (! str_starts_with($bytes, self::PNG_SIGNATURE)) {
            return self::INDETERMINATE;
        }

        $offset = strlen(self::PNG_SIGNATURE);

        while ($offset + 8 <= strlen($bytes)) {
            $length = unpack('N', substr($bytes, $offset, 4))[1];
            $type = substr($bytes, $offset + 4, 4);

            if ($type === 'acTL') {
                // Animation Control Chunk: the APNG marker.
                return self::ANIMATED;
            }

            if ($type === 'IEND') {
                return self::STATIC;
            }

            // Chunk payload plus its CRC.
            $offset += 12 + $length;
        }

        return self::INDETERMINATE;
    }

    private function inspectWebp(string $bytes): string
    {
        if (strlen($bytes) < 12 || ! str_starts_with($bytes, 'RIFF') || ! str_starts_with(substr($bytes, 8, 4), 'WEBP')) {
            return self::INDETERMINATE;
        }

        $offset = 12;
        $length = strlen($bytes);
        $extended = false;

        while ($offset + 8 <= $length) {
            $fourcc = substr($bytes, $offset, 4);
            $payloadLength = unpack('V', substr($bytes, $offset + 4, 4))[1];

            if ($fourcc === 'ANMF') {
                return self::ANIMATED;
            }

            if ($fourcc === 'VP8X' && $payloadLength >= 1) {
                $extended = true;
                // Byte 0, bit 1: the canvas-has-animation flag.
                if ((ord($bytes[$offset + 8]) & 0b10) !== 0) {
                    return self::ANIMATED;
                }
            }

            // RIFF chunks pad odd payloads to an even boundary.
            $offset += 8 + $payloadLength + ($payloadLength % 2);
        }

        return $extended || $offset === $length ? self::STATIC : self::INDETERMINATE;
    }
}
