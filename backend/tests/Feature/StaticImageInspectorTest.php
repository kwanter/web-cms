<?php

namespace Tests\Feature;

use App\Support\Media\StaticImageInspector;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StaticImageInspectorTest extends TestCase
{
    private StaticImageInspector $inspector;

    protected function setUp(): void
    {
        parent::setUp();

        $this->inspector = new StaticImageInspector;
    }

    public static function pngFixtures(): array
    {
        return [
            'static png' => [self::staticPng(), StaticImageInspector::STATIC],
            'apng with actl' => [self::png(['acTL' => "\x00\x00\x00\x02\x00\x00\x00\x00"]), StaticImageInspector::ANIMATED],
        ];
    }

    public static function webpFixtures(): array
    {
        return [
            'simple lossy webp' => [self::webp(['VP8 ' => str_repeat("\x00", 10)]), StaticImageInspector::STATIC],
            'simple lossless webp' => [self::webp(['VP8L' => str_repeat("\x00", 5)]), StaticImageInspector::STATIC],
            'extended static webp' => [self::webp([
                'VP8X' => "\x00".str_repeat("\x00", 9),
                'VP8 ' => str_repeat("\x00", 10),
            ]), StaticImageInspector::STATIC],
            'extended animated webp flag' => [self::webp(['VP8X' => "\x02".str_repeat("\x00", 9)]), StaticImageInspector::ANIMATED],
            'webp with anmf frames' => [self::webp([
                'VP8X' => "\x02".str_repeat("\x00", 9),
                'ANMF' => "\x00\x00\x00\x00",
            ]), StaticImageInspector::ANIMATED],
        ];
    }

    #[DataProvider('pngFixtures')]
    public function test_classifies_png_animation_chunks(string $bytes, string $expected): void
    {
        $this->assertSame($expected, $this->inspector->inspect('image/png', $bytes));
    }

    #[DataProvider('webpFixtures')]
    public function test_classifies_webp_animation_structure(string $bytes, string $expected): void
    {
        $this->assertSame($expected, $this->inspector->inspect('image/webp', $bytes));
    }

    public static function indeterminateFixtures(): array
    {
        return [
            'truncated png header' => ['image/png', "\x89PNG\r\n\x1a\n\x00\x00"],
            'png truncated mid-chunk' => ['image/png', substr(self::png([]), 0, 30)],
            'png cut inside a chunk payload' => ['image/png', substr(self::png(['acTL' => random_bytes(16)]), 0, 40)],
            'png missing iend crc' => ['image/png', substr(self::png([]), 0, -4)],
            'truncated webp riff' => ['image/webp', 'RIFF'],
            'webp missing riff magic' => ['image/webp', 'NOTRIFF WEBPDATA'],
            'webp cut inside a chunk' => ['image/webp', substr(self::webp(['VP8 ' => random_bytes(24)]), 0, 16)],
            'webp has no image chunk' => ['image/webp', self::webp([])],
            'webp declared riff size exceeds bytes' => ['image/webp', substr_replace(self::webp(['VP8 ' => "\x00\x00\x00\x00"]), pack('V', 100), 4, 4)],
            'foreign mime' => ['image/jpeg', self::png([])],
            'empty bytes' => ['image/png', ''],
        ];
    }

    #[DataProvider('indeterminateFixtures')]
    public function test_rejects_malformed_or_unknown_structure_as_indeterminate(string $mime, string $bytes): void
    {
        $this->assertSame(StaticImageInspector::INDETERMINATE, $this->inspector->inspect($mime, $bytes));
    }

    /**
     * A guaranteed-valid static PNG produced by GD; the inspector must accept
     * real encoder output, not just hand-built structures.
     */
    private static function staticPng(): string
    {
        $image = imagecreatetruecolor(1, 1);
        ob_start();
        imagepng($image);
        imagedestroy($image);

        return (string) ob_get_clean();
    }

    /**
     * A minimal-but-valid PNG: signature, IHDR, optional extra chunks, IDAT,
     * IEND. Extra chunk CRCs are zero-filled; the inspector reads structure,
     * not checksums.
     *
     * @param  array<string, string>  $extra  Extra chunks inserted before IDAT,
     *                                        keyed by four-byte chunk type.
     */
    private static function png(array $extra): string
    {
        $chunks = "\x00\x00\x00\x0dIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89";
        foreach ($extra as $type => $payload) {
            $chunks .= pack('N', strlen($payload)).$type.$payload.pack('N', 0);
        }
        $chunks .= "\x00\x00\x00\x00IDAT\x08\xd7\x63\x60\x00\x00\x00\x00\x00IEND\xaeB`\x82";

        return "\x89PNG\r\n\x1a\n".$chunks;
    }

    /**
     * A minimal RIFF/WEBP container with whole top-level chunks.
     *
     * @param  array<string, string>  $chunks  Payload bytes keyed by fourcc;
     *                                         VP8X payloads start at the flags byte.
     */
    private static function webp(array $chunks): string
    {
        $body = 'WEBP';
        foreach ($chunks as $fourcc => $payload) {
            $body .= $fourcc.pack('V', strlen($payload)).$payload;
            if (strlen($payload) % 2 === 1) {
                $body .= "\x00";
            }
        }

        return 'RIFF'.pack('V', strlen($body)).$body;
    }
}
