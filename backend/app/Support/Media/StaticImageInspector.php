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
        $totalLength = strlen($bytes);
        $hasHeader = false;
        $hasImageData = false;

        while ($offset < $totalLength) {
            if ($totalLength - $offset < 12) {
                return self::INDETERMINATE;
            }

            $chunkLength = unpack('N', substr($bytes, $offset, 4))[1];
            $type = substr($bytes, $offset + 4, 4);

            if ($chunkLength > $totalLength - $offset - 12) {
                return self::INDETERMINATE;
            }

            if (! $hasHeader) {
                if ($type !== 'IHDR' || $chunkLength !== 13) {
                    return self::INDETERMINATE;
                }

                $hasHeader = true;
            } elseif ($type === 'IHDR') {
                return self::INDETERMINATE;
            }

            if ($type === 'acTL') {
                // Animation Control Chunk: the APNG marker.
                return self::ANIMATED;
            }

            if ($type === 'IDAT') {
                $hasImageData = true;
            }

            if ($type === 'IEND') {
                if ($chunkLength !== 0 || ! $hasImageData) {
                    return self::INDETERMINATE;
                }

                $offset += 12;

                return $offset === strlen($bytes) ? self::STATIC : self::INDETERMINATE;
            }

            // Chunk payload plus its CRC.
            $offset += 12 + $chunkLength;
        }

        return self::INDETERMINATE;
    }

    private function inspectWebp(string $bytes): string
    {
        $length = strlen($bytes);
        if ($length < 12 || ! str_starts_with($bytes, 'RIFF') || ! str_starts_with(substr($bytes, 8, 4), 'WEBP')) {
            return self::INDETERMINATE;
        }

        $riffLength = unpack('V', substr($bytes, 4, 4))[1];
        if ($riffLength !== $length - 8) {
            return self::INDETERMINATE;
        }

        $offset = 12;
        $hasImageData = false;

        while ($offset < $length) {
            if ($length - $offset < 8) {
                return self::INDETERMINATE;
            }

            $fourcc = substr($bytes, $offset, 4);
            $payloadLength = unpack('V', substr($bytes, $offset + 4, 4))[1];
            $chunkLength = 8 + $payloadLength + ($payloadLength % 2);
            if ($chunkLength > $length - $offset) {
                return self::INDETERMINATE;
            }

            if ($fourcc === 'ANMF') {
                return self::ANIMATED;
            }

            if ($fourcc === 'VP8X') {
                if ($offset !== 12 || $payloadLength !== 10) {
                    return self::INDETERMINATE;
                }

                // Byte 0, bit 1: the canvas-has-animation flag.
                if ((ord($bytes[$offset + 8]) & 0b10) !== 0) {
                    return self::ANIMATED;
                }
            }

            if ($fourcc === 'VP8 ' || $fourcc === 'VP8L') {
                $minimumLength = $fourcc === 'VP8 ' ? 10 : 5;
                if ($payloadLength < $minimumLength) {
                    return self::INDETERMINATE;
                }

                $hasImageData = true;
            }

            // RIFF chunks pad odd payloads to an even boundary.
            $offset += $chunkLength;
        }

        return $hasImageData ? self::STATIC : self::INDETERMINATE;
    }
}
